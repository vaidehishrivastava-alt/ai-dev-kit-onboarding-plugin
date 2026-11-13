import assert from "node:assert/strict";
import test from "node:test";
import {
  buildPreCommitContent,
  parsePreCommitValues,
  validateIacPrefix,
  validateServiceDir,
  validateWorkersGlob,
} from "./preCommit";
import { PRE_COMMIT_TEMPLATE } from "./preCommitTemplate";

test("parses placeholder directory values as empty", () => {
  assert.deepEqual(parsePreCommitValues(PRE_COMMIT_TEMPLATE), {
    serviceDir: "",
    workersGlob: "",
    iacPrefix: "",
  });
});

test("round-trips configured directory values", () => {
  const content = buildPreCommitContent({
    serviceDir: "billing-api",
    workersGlob: "workers/.*",
    iacPrefix: "infra",
  });
  assert.deepEqual(parsePreCommitValues(content), {
    serviceDir: "billing-api",
    workersGlob: "workers/.*",
    iacPrefix: "infra",
  });
  assert.match(content, /files: \^codebase\/infra/);
});

test("omits Terraform hooks when no IaC directory is configured", () => {
  const content = buildPreCommitContent({
    serviceDir: "billing-api",
    workersGlob: "workers/.*",
    iacPrefix: "",
  });
  assert.doesNotMatch(content, /id: terraform_fmt|id: terraform_validate|<iac-repo-prefix>/);
  assert.doesNotMatch(content, /^  # ── Terraform/m);
  assert.match(content, /General hygiene/);
});

test("supports core-service-only configurations without worker repositories", () => {
  const content = buildPreCommitContent({
    serviceDir: "billing-api",
    workersGlob: "",
    iacPrefix: "",
  });
  assert.match(content, /files: \^codebase\/billing-api\/service\//);
  assert.doesNotMatch(content, /<lambdas-or-workers>|workers\/\.\*/);
});

test("rejects unsafe values that could alter generated config", () => {
  assert.match(validateServiceDir("../api") ?? "", /single directory/);
  assert.match(validateWorkersGlob("workers/../../secrets") ?? "", /workspace-relative/);
  assert.match(validateIacPrefix("infra\nrepos:") ?? "", /single IaC directory/);
});
