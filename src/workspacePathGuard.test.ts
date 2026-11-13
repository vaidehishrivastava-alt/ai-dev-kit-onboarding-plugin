import assert from "node:assert/strict";
import test from "node:test";
import { assertPathHasNoSymlinks } from "./workspacePathGuard";

const directory = 1;
const symbolicLink = 64;

function operations(stats: Map<string, number>) {
  return {
    joinPath: (base: string, segment: string) => `${base}/${segment}`,
    stat: async (uri: string) => {
      const type = stats.get(uri);
      if (type === undefined) throw { code: "FileNotFound" };
      return { type };
    },
    isNotFound: (error: unknown) =>
      Boolean(error && typeof error === "object" && "code" in error && error.code === "FileNotFound"),
    isSymbolicLink: (stat: { type: number }) => Boolean(stat.type & symbolicLink),
    isDirectory: (stat: { type: number }) => Boolean(stat.type & directory),
  };
}

test("rejects symbolic-link parent directories", async () => {
  const stats = new Map([
    ["workspace/codebase", directory],
    ["workspace/codebase/workers", symbolicLink],
  ]);
  await assert.rejects(
    assertPathHasNoSymlinks("workspace", "codebase/workers/repo", operations(stats)),
    /contains a symbolic link/,
  );
});

test("allows a path whose first missing component will be created", async () => {
  const stats = new Map([["workspace", directory]]);
  await assert.doesNotReject(
    assertPathHasNoSymlinks("workspace", "config/repos.json", operations(stats)),
  );
});

test("rejects paths that escape the workspace", async () => {
  await assert.rejects(
    assertPathHasNoSymlinks("workspace", "../outside/file", operations(new Map())),
    /Invalid workspace-relative path/,
  );
});
