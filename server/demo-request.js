import { Buffer } from "node:buffer";
import process from "node:process";
import nodemailer from "nodemailer";

const endpointPath = "/api/demo-request";
const maxBodyBytes = 16 * 1024;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const propertyTypes = new Set(["Hotel", "Motel", "Resort", "Hospitality Group"]);

function sanitizeText(value) {
  return Array.from(value.normalize("NFC"), (character) => {
    const codePoint = character.codePointAt(0);
    return codePoint < 32 || codePoint === 127 ? " " : character;
  })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

class RequestError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

function sendJson(response, status, body) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(body));
}

async function readJsonBody(request) {
  if (request.body !== undefined) {
    let parsedBody = request.body;

    try {
      if (Buffer.isBuffer(parsedBody)) {
        if (parsedBody.length > maxBodyBytes) {
          throw new RequestError(413, "Request body is too large.");
        }
        parsedBody = JSON.parse(parsedBody.toString("utf8"));
      } else if (typeof parsedBody === "string") {
        if (Buffer.byteLength(parsedBody, "utf8") > maxBodyBytes) {
          throw new RequestError(413, "Request body is too large.");
        }
        parsedBody = JSON.parse(parsedBody);
      } else if (parsedBody && typeof parsedBody === "object") {
        if (Buffer.byteLength(JSON.stringify(parsedBody), "utf8") > maxBodyBytes) {
          throw new RequestError(413, "Request body is too large.");
        }
      } else {
        throw new RequestError(400, "Request body must be valid JSON.");
      }

      return parsedBody;
    } catch (error) {
      if (error instanceof RequestError) throw error;
      throw new RequestError(400, "Request body must be valid JSON.");
    }
  }

  const chunks = [];
  let bytesRead = 0;

  for await (const chunk of request) {
    bytesRead += chunk.length;
    if (bytesRead > maxBodyBytes) {
      throw new RequestError(413, "Request body is too large.");
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new RequestError(400, "Request body must be valid JSON.");
  }
}

function validateDemoRequest(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new RequestError(400, "Please provide a valid demo request.");
  }

  const fields = {};
  const readText = (key, label, maxLength, required = true) => {
    const value = body[key];
    if (typeof value !== "string") {
      if (!required && value === undefined) return "";
      fields[key] = `${label} must be text.`;
      return "";
    }

    const trimmed = sanitizeText(value);
    if (required && !trimmed) fields[key] = `${label} is required.`;
    if (trimmed.length > maxLength) fields[key] = `${label} is too long.`;
    return trimmed;
  };

  const fullName = readText("fullName", "Full name", 120);
  const email = readText("email", "Work email", 254);
  const company = readText("company", "Hotel / Company name", 160);
  const country = readText("country", "Country", 100);
  const city = readText("city", "City", 100);
  const propertyType = readText("propertyType", "Property type", 40);
  const roomCount = readText("roomCount", "Number of rooms", 16);
  const currentPms = readText("currentPms", "Current PMS", 160, false);
  const phone = readText("phone", "Phone number", 40, false);
  const message = readText("message", "Message", 2000, false);
  const contactConsent = body.contactConsent;
  const whatsappConsent = body.whatsappConsent === undefined ? false : body.whatsappConsent;

  if (email && !emailPattern.test(email)) {
    fields.email = "Please enter a valid work email.";
  }
  if (propertyType && !propertyTypes.has(propertyType)) {
    fields.propertyType = "Select a valid property type.";
  }
  if (roomCount && (!/^\d+$/.test(roomCount) || !Number.isSafeInteger(Number(roomCount)) || Number(roomCount) < 1)) {
    fields.roomCount = "Number of rooms must be a positive whole number.";
  }
  if (typeof contactConsent !== "boolean" || !contactConsent) {
    fields.contactConsent = "Consent to be contacted is required.";
  }
  if (typeof whatsappConsent !== "boolean") {
    fields.whatsappConsent = "WhatsApp consent must be true or false.";
  } else if (whatsappConsent && !phone) {
    fields.phone = "A phone number is required to opt in to WhatsApp communication.";
  }

  if (Object.keys(fields).length) {
    throw new RequestError(400, "Please correct the highlighted fields.", fields);
  }

  return {
    fullName,
    email,
    company,
    country,
    city,
    propertyType,
    roomCount,
    currentPms,
    phone,
    message,
    contactConsent,
    whatsappConsent,
  };
}

function smtpConfiguration(env) {
  const required = [
    "DEMO_RECIPIENT_EMAIL",
    "SMTP_HOST",
    "SMTP_USER",
    "SMTP_PASSWORD",
    "SMTP_FROM",
  ];
  const missing = required.filter((key) => !env[key]?.trim());
  if (missing.length) {
    throw new Error("SMTP configuration is incomplete.");
  }

  const recipients = env.DEMO_RECIPIENT_EMAIL.split(",").map((address) => address.trim());
  if (recipients.some((address) => !emailPattern.test(address))) {
    throw new Error("SMTP recipient configuration is invalid.");
  }

  const port = Number(env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP port configuration is invalid.");
  }

  const secure = env.SMTP_SECURE === undefined
    ? port === 465
    : env.SMTP_SECURE === "true";
  if (env.SMTP_SECURE !== undefined && !["true", "false"].includes(env.SMTP_SECURE)) {
    throw new Error("SMTP security configuration is invalid.");
  }

  const from = env.SMTP_FROM.trim();
  if (/[\r\n]/.test(from)) {
    throw new Error("SMTP sender configuration is invalid.");
  }

  return {
    recipients,
    transport: {
      host: env.SMTP_HOST.trim(),
      port,
      secure,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASSWORD,
      },
    },
    from,
  };
}

function redactSensitiveValues(value, env) {
  if (value === undefined || value === null) return undefined;

  let safeValue = String(value).replace(/[\r\n\t]+/g, " ").slice(0, 2000);
  const sensitiveValues = [
    env.SMTP_PASSWORD,
    env.SMTP_USER,
    env.SMTP_FROM,
    env.DEMO_RECIPIENT_EMAIL,
  ]
    .filter((secret) => typeof secret === "string" && secret.length > 0)
    .sort((left, right) => right.length - left.length);

  for (const secret of sensitiveValues) {
    const escapedSecret = secret.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    safeValue = safeValue.replace(new RegExp(escapedSecret, "gi"), "[REDACTED]");
  }

  return safeValue
    .replace(
      /\b(password|passwd|secret|access[_ -]?token|credential)\b\s*[:=]\s*("[^"]*"|'[^']*'|[^\s,;]+)/gi,
      "$1=[REDACTED]",
    )
    .replace(/\bAUTH\s+(?:PLAIN|LOGIN)\s+[A-Za-z0-9+/=]+/gi, "AUTH [REDACTED]");
}

function getSafeErrorDetails(error, env) {
  const details = {
    name: redactSensitiveValues(error?.name || "Error", env),
    message: redactSensitiveValues(error?.message || String(error), env),
  };

  for (const key of ["code", "responseCode", "command", "response"]) {
    const value = redactSensitiveValues(error?.[key], env);
    if (value !== undefined) details[key] = value;
  }

  return details;
}

export function createDemoRequestHandler({
  env = process.env,
  createTransport = (options) => nodemailer.createTransport(options),
  now = () => new Date(),
  logError = (message, details) => console.error(message, JSON.stringify(details)),
} = {}) {
  return async (request, response) => {
    const requestUrl = new URL(request.url, "http://localhost");
    if (requestUrl.pathname !== endpointPath) {
      sendJson(response, 404, { error: "Not found." });
      return;
    }
    if (request.method !== "POST") {
      response.setHeader("Allow", "POST");
      sendJson(response, 405, { error: "Method not allowed." });
      return;
    }
    if (!request.headers["content-type"]?.toLowerCase().startsWith("application/json")) {
      sendJson(response, 415, { error: "Content-Type must be application/json." });
      return;
    }

    try {
      const body = await readJsonBody(request);
      const details = validateDemoRequest(body);
      const config = smtpConfiguration(env);
      const transport = createTransport(config.transport);
      const submittedAt = now().toISOString();
      const text = [
        "New EZinn Request a Demo submission",
        "",
        `Contact Name: ${details.fullName}`,
        `Business Email: ${details.email}`,
        `Company / Property Name: ${details.company}`,
        `Country: ${details.country}`,
        `City: ${details.city}`,
        `Property Type: ${details.propertyType}`,
        `Number of Rooms: ${details.roomCount}`,
        `Current PMS: ${details.currentPms || "(not provided)"}`,
        `Phone Number: ${details.phone || "(not provided)"}`,
        `Optional Message: ${details.message || "(not provided)"}`,
        `Contact Consent: ${details.contactConsent ? "Yes" : "No"}`,
        `WhatsApp Communication Consent: ${details.whatsappConsent ? "Yes" : "No"}`,
        `Submission Date and Time (UTC): ${submittedAt}`,
      ].join("\n");
      const info = await transport.sendMail({
        from: config.from,
        to: config.recipients,
        replyTo: details.email,
        subject: "New EZinn Request a Demo",
        text,
      });

      const acceptedRecipients = Array.isArray(info?.accepted) ? info.accepted : [];
      const acceptedAddresses = new Set(
        acceptedRecipients
          .filter((address) => typeof address === "string")
          .map((address) => address.trim().toLowerCase()),
      );
      const unacceptedRecipients = config.recipients.filter(
        (address) => !acceptedAddresses.has(address.toLowerCase()),
      );
      if (unacceptedRecipients.length > 0) {
        throw new Error("One or more recipients did not accept the email.");
      }

      sendJson(response, 200, {
        message: "Your demo request has been received and is pending EZinn review.",
      });
    } catch (error) {
      if (error instanceof RequestError) {
        sendJson(response, error.status, {
          error: error.message,
          ...(error.fields ? { fields: error.fields } : {}),
        });
        return;
      }

      logError(
        "Demo request email delivery failed:",
        getSafeErrorDetails(error, env),
      );
      sendJson(response, 502, {
        error: "We couldn't send your request right now. Please try again.",
      });
    }
  };
}
