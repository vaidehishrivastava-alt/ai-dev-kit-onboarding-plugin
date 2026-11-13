import assert from "node:assert/strict";
import test from "node:test";
import {
  hashContent,
  parseCodeowners,
  validateCodeowners,
} from "./codeowners";

test("parses active ownership rules and ignores comments", () => {
  assert.deepEqual(parseCodeowners("# comment\n\n/src/ @team @person\n"), [
    { pattern: "/src/", owners: "@team @person" },
  ]);
});

test("requires valid ownership rules", () => {
  assert.equal(validateCodeowners("# comments only"), "Add at least one ownership rule before saving.");
  assert.match(validateCodeowners("/src/ team") ?? "", /Line 1/);
  assert.equal(validateCodeowners("/src/ @team"), null);
});

test("hashes content consistently", () => {
  assert.equal(hashContent("same"), hashContent("same"));
  assert.notEqual(hashContent("same"), hashContent("changed"));
});
