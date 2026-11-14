import assert from "node:assert/strict";
import test from "node:test";
import handler from "./demo.js";

test("private demo endpoint is unavailable for every production request", () => {
  for (const method of ["GET", "POST", "HEAD"]) {
    const headers = {};
    let responseStatus;
    let responseBody;
    const response = {
      setHeader(name, value) {
        headers[name] = value;
      },
      status(status) {
        responseStatus = status;
        return this;
      },
      json(body) {
        responseBody = body;
      },
    };

    handler({ method }, response);

    assert.equal(responseStatus, 404);
    assert.deepEqual(responseBody, { error: "Not found." });
    assert.equal(headers["Cache-Control"], "no-store");
    assert.equal(headers["X-Content-Type-Options"], "nosniff");
  }
});
