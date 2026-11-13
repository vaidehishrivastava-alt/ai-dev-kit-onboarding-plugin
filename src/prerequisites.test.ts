import assert from "node:assert/strict";
import test from "node:test";
import { checkPrerequisites } from "./prerequisites";

test("reports required tools and accepts either Copilot CLI installation", () => {
  const tools = checkPrerequisites((command, args) => {
    if (args[0] === "copilot") return true;
    return command === (process.platform === "win32" ? "where.exe" : "which") &&
      ["git", "node", "python3", "gh", "pre-commit"].includes(args[0]);
  });

  assert.deepEqual(tools.map((tool) => tool.id), [
    "git",
    "node",
    "python3",
    "gh",
    "pre-commit",
    "copilot",
  ]);
  assert.ok(tools.every((tool) => tool.installed));
});

test("detects Copilot via the gh extension when standalone CLI is absent", () => {
  const commands: string[][] = [];
  const tools = checkPrerequisites((command, args) => {
    commands.push([command, ...args]);
    if (args.length === 2 && args[0] === "copilot" && args[1] === "--version") return true;
    return args[0] === "gh";
  });

  assert.equal(tools.find((tool) => tool.id === "copilot")?.installed, true);
  assert.ok(commands.some((call) => call[0] === "gh" && call[1] === "copilot"));
});

test("reports missing tools without claiming they are installed", () => {
  const tools = checkPrerequisites(() => false);
  assert.ok(tools.every((tool) => !tool.installed));
});
