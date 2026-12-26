import { test } from "node:test";
import assert from "node:assert/strict";
import { describeFetchFailure } from "../server/monitor-error";

test("outage history shows the network reason behind fetch failed", () => {
  const fail = (cause: unknown) => Object.assign(new TypeError("fetch failed"), { cause });
  assert.equal(describeFetchFailure(fail({ code: "ENOTFOUND" })), "fetch failed: DNS lookup failed [ENOTFOUND]");
  assert.equal(describeFetchFailure(fail({ errors: [{ code: "ETIMEDOUT" }, { code: "ENETUNREACH" }] })),
    "fetch failed: connection timed out [ETIMEDOUT], network unreachable [ENETUNREACH]");
  assert.equal(describeFetchFailure(fail({ code: "SOMETHING_NEW" })), "fetch failed: SOMETHING_NEW");
  assert.equal(describeFetchFailure(fail(undefined)), "fetch failed");
  assert.equal(describeFetchFailure(null), "Connection failed");
});
