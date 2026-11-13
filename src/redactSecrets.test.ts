import assert from "node:assert/strict";
import test from "node:test";
import { redactSecrets } from "./redactSecrets";

test("redacts both old and new secrets from previews", () => {
  const preview = redactSecrets("old-token and new-token", ["new-token", "old-token"]);
  assert.equal(preview, "[REDACTED] and [REDACTED]");
  assert.ok(!preview.includes("old-token"));
  assert.ok(!preview.includes("new-token"));
});

test("redacts longer secrets before their prefixes", () => {
  assert.equal(redactSecrets("token-plus token", ["token", "token-plus"]), "[REDACTED] [REDACTED]");
});
