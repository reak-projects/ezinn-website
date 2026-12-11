import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { createDemoRequestHandler } from "./demo-request.js";

const validRequest = {
  fullName: "Avery Smith",
  email: "avery@example.com",
  company: "Harbor Hotel",
  country: "United States",
  city: "Portland",
  propertyType: "Hotel",
  roomCount: "80",
  currentPms: "Sample PMS",
  phone: "+1 555 010 2000",
  message: "Please contact me next week.",
  contactConsent: true,
  whatsappConsent: false,
};

const testEnv = {
  DEMO_RECIPIENT_EMAIL: "sales@ezinn.example, demos@ezinn.example",
  SMTP_HOST: "smtp.example.com",
  SMTP_PORT: "587",
  SMTP_SECURE: "false",
  SMTP_USER: "smtp-user",
  SMTP_PASSWORD: "smtp-password",
  SMTP_FROM: "EZinn Demo Form <no-reply@ezinn.example>",
};

async function withApi(options, run) {
  const server = createServer(createDemoRequestHandler(options));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();

  try {
    await run(`http://127.0.0.1:${address.port}/api/demo-request`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

async function postRequest(url, body = validRequest) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("valid demo request sends all submitted details and a server timestamp", async () => {
  let sentMessage;
  const recipients = testEnv.DEMO_RECIPIENT_EMAIL.split(",").map((address) => address.trim());

  await withApi({
    env: testEnv,
    now: () => new Date("2026-11-04T04:37:56.000Z"),
    createTransport: () => ({
      sendMail: async (message) => {
        sentMessage = message;
        return { accepted: recipients };
      },
    }),
  }, async (url) => {
    const response = await postRequest(url);
    assert.equal(response.status, 200);
    assert.deepEqual(sentMessage.to, recipients);
    assert.equal(sentMessage.replyTo, validRequest.email);
    for (const [label, value] of [
      ["Contact Name", validRequest.fullName],
      ["Business Email", validRequest.email],
      ["Company / Property Name", validRequest.company],
      ["Country", validRequest.country],
      ["City", validRequest.city],
      ["Property Type", validRequest.propertyType],
      ["Number of Rooms", validRequest.roomCount],
      ["Current PMS", validRequest.currentPms],
      ["Phone Number", validRequest.phone],
      ["Optional Message", validRequest.message],
      ["Contact Consent", "Yes"],
      ["WhatsApp Communication Consent", "No"],
      ["Submission Date and Time (UTC)", "2026-11-04T04:37:56.000Z"],
    ]) {
      assert.ok(sentMessage.text.includes(`${label}: ${value}`), `Missing email field ${label}`);
    }
  });
});

test("valid optional communication choices are included in the notification", async () => {
  let sentMessage;
  const request = {
    ...validRequest,
    currentPms: "",
    phone: "+44 20 0000 0000",
    whatsappConsent: true,
  };

  await withApi({
    env: testEnv,
    createTransport: () => ({
      sendMail: async (message) => {
        sentMessage = message;
        return { accepted: testEnv.DEMO_RECIPIENT_EMAIL.split(",").map((address) => address.trim()) };
      },
    }),
  }, async (url) => {
    const response = await postRequest(url, request);
    assert.equal(response.status, 200);
    assert.match(sentMessage.text, /Current PMS: \(not provided\)/);
    assert.match(sentMessage.text, /WhatsApp Communication Consent: Yes/);
  });
});

test("missing required fields and contact consent are rejected without attempting email", async () => {
  let sendAttempts = 0;
  await withApi({
    env: testEnv,
    createTransport: () => ({
      sendMail: async () => {
        sendAttempts += 1;
        return { accepted: testEnv.DEMO_RECIPIENT_EMAIL.split(",").map((address) => address.trim()) };
      },
    }),
  }, async (url) => {
    const missingResponse = await postRequest(url, {});
    const missingResult = await missingResponse.json();
    assert.equal(missingResponse.status, 400);
    for (const field of ["fullName", "email", "company", "country", "city", "propertyType", "roomCount", "contactConsent"]) {
      assert.equal(typeof missingResult.fields[field], "string", `Expected ${field} validation error`);
    }

    const noConsentResponse = await postRequest(url, { ...validRequest, contactConsent: false });
    const noConsentResult = await noConsentResponse.json();
    assert.equal(noConsentResponse.status, 400);
    assert.equal(typeof noConsentResult.fields.contactConsent, "string");

    assert.equal(sendAttempts, 0);
  });
});

test("invalid email, property type, and room count are rejected", async () => {
  let sendAttempts = 0;
  const invalidRequest = {
    ...validRequest,
    email: "not-an-email",
    propertyType: "Other",
    roomCount: "0",
  };
  await withApi({
    env: testEnv,
    createTransport: () => ({
      sendMail: async () => {
        sendAttempts += 1;
        return { accepted: testEnv.DEMO_RECIPIENT_EMAIL.split(",").map((address) => address.trim()) };
      },
    }),
  }, async (url) => {
    const response = await postRequest(url, invalidRequest);
    const result = await response.json();
    assert.equal(response.status, 400);
    assert.equal(typeof result.fields.email, "string");
    assert.equal(typeof result.fields.propertyType, "string");
    assert.equal(typeof result.fields.roomCount, "string");
    assert.equal(sendAttempts, 0);
  });
});

test("WhatsApp opt-in requires a phone number and no opt-in needs none", async () => {
  let sendAttempts = 0;
  await withApi({
    env: testEnv,
    createTransport: () => ({
      sendMail: async () => {
        sendAttempts += 1;
        return { accepted: testEnv.DEMO_RECIPIENT_EMAIL.split(",").map((address) => address.trim()) };
      },
    }),
  }, async (url) => {
    const noOptInResponse = await postRequest(url, {
      ...validRequest,
      phone: "",
      whatsappConsent: false,
    });
    assert.equal(noOptInResponse.status, 200);

    const optInResponse = await postRequest(url, {
      ...validRequest,
      phone: "",
      whatsappConsent: true,
    });
    const optInResult = await optInResponse.json();
    assert.equal(optInResponse.status, 400);
    assert.equal(typeof optInResult.fields.phone, "string");
    assert.equal(sendAttempts, 1);
  });
});

test("server trims and removes control characters from submitted text", async () => {
  let sentMessage;
  await withApi({
    env: testEnv,
    createTransport: () => ({
      sendMail: async (message) => {
        sentMessage = message;
        return { accepted: testEnv.DEMO_RECIPIENT_EMAIL.split(",").map((address) => address.trim()) };
      },
    }),
  }, async (url) => {
    const response = await postRequest(url, {
      ...validRequest,
      fullName: "  Avery\nSmith  ",
      company: " Harbor\tHotel ",
    });
    assert.equal(response.status, 200);
    assert.match(sentMessage.text, /Contact Name: Avery Smith/);
    assert.match(sentMessage.text, /Company \/ Property Name: Harbor Hotel/);
  });
});

test("delivery failures return an error and a later retry can succeed", async () => {
  let sendAttempts = 0;

  await withApi({
    env: testEnv,
    createTransport: () => ({
      sendMail: async () => {
        sendAttempts += 1;
        if (sendAttempts === 1) throw Object.assign(new Error("SMTP unavailable"), { code: "ECONNECTION" });
        return { accepted: testEnv.DEMO_RECIPIENT_EMAIL.split(",").map((address) => address.trim()) };
      },
    }),
  }, async (url) => {
    const failedResponse = await postRequest(url);
    const failure = await failedResponse.json();
    assert.equal(failedResponse.status, 502);
    assert.match(failure.error, /try again/i);

    const retryResponse = await postRequest(url);
    assert.equal(retryResponse.status, 200);
    assert.equal(sendAttempts, 2);
  });
});

test("invalid configured recipient addresses prevent the SMTP send", async () => {
  let sendAttempts = 0;
  const env = {
    ...testEnv,
    DEMO_RECIPIENT_EMAIL: "sales@ezinn.example, invalid-address",
  };

  await withApi({
    env,
    createTransport: () => ({
      sendMail: async () => {
        sendAttempts += 1;
        return { accepted: [] };
      },
    }),
  }, async (url) => {
    const response = await postRequest(url);
    const result = await response.json();

    assert.equal(response.status, 502);
    assert.match(result.error, /try again/i);
    assert.equal(sendAttempts, 0);
  });
});

test("partial recipient acceptance returns a delivery failure", async () => {
  const recipients = testEnv.DEMO_RECIPIENT_EMAIL.split(",").map((address) => address.trim());
  let sentMessage;

  await withApi({
    env: testEnv,
    createTransport: () => ({
      sendMail: async (message) => {
        sentMessage = message;
        return { accepted: [recipients[0]], rejected: [recipients[1]] };
      },
    }),
  }, async (url) => {
    const response = await postRequest(url);
    const result = await response.json();

    assert.deepEqual(sentMessage.to, recipients);
    assert.equal(response.status, 502);
    assert.match(result.error, /try again/i);
  });
});

test("missing SMTP configuration fails safely without accepting a request", async () => {
  await withApi({ env: {}, createTransport: () => assert.fail("transport must not be created") }, async (url) => {
    const response = await postRequest(url);
    const result = await response.json();
    assert.equal(response.status, 502);
    assert.match(result.error, /try again/i);
    assert.doesNotMatch(JSON.stringify(result), /SMTP|password|credential/i);
  });
});
