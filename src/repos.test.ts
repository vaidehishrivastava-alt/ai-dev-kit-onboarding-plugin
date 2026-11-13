import assert from "node:assert/strict";
import test from "node:test";
import { validateReposConfig } from "./repoConfig";

test("validates GitHub organization, protocol, and selected repo tiers", () => {
  assert.deepEqual(validateReposConfig({
    github: { org: "example-org", protocol: "https" },
    repos: [{ name: "billing-api", tier: "core" }, { name: "worker_one", tier: "worker" }],
  }), {
    github: { org: "example-org", protocol: "https" },
    repos: [{ name: "billing-api", tier: "core" }, { name: "worker_one", tier: "worker" }],
  });
});

test("rejects unsafe organizations, repository names, duplicates, and empty selections", () => {
  const config = (org: string, repos: Array<{ name: string; tier: "core" | "worker" }>) => ({
    github: { org, protocol: "ssh" as const },
    repos,
  });
  assert.throws(() => validateReposConfig(config("../outside", [{ name: "repo", tier: "core" }])) , /organization/);
  assert.throws(() => validateReposConfig(config("org", [{ name: "../outside", tier: "core" }])), /names and tiers/);
  assert.throws(() => validateReposConfig(config("org", [
    { name: "repo", tier: "core" },
    { name: "repo", tier: "worker" },
  ])), /selected more than once/);
  assert.throws(() => validateReposConfig(config("org", [])), /Select at least one/);
});
