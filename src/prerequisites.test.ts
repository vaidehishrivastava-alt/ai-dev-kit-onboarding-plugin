import assert from "node:assert/strict";
import test from "node:test";
import { checkPrerequisites, getPrerequisiteInstallCommand } from "./prerequisites";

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

test("provides fixed Homebrew install commands for missing macOS prerequisites", () => {
  const tools = checkPrerequisites(
    (command, args) => command === "/opt/homebrew/bin/brew" && args[0] === "--version",
    "darwin",
  );

  assert.deepEqual(
    tools.map((tool) => tool.installCommand),
    [
      "/opt/homebrew/bin/brew install git",
      "/opt/homebrew/bin/brew install node",
      "/opt/homebrew/bin/brew install python",
      "/opt/homebrew/bin/brew install gh",
      "/opt/homebrew/bin/brew install pre-commit",
      "/opt/homebrew/bin/brew install --cask copilot-cli",
    ],
  );
});

test("does not offer package-manager installs off macOS or for unknown tools", () => {
  assert.equal(getPrerequisiteInstallCommand("git", "linux", "brew"), undefined);
  assert.equal(getPrerequisiteInstallCommand("unknown", "darwin", "brew"), undefined);
});

test("shows Homebrew setup guidance when macOS has no detected Homebrew", () => {
  const tools = checkPrerequisites(() => false, "darwin");
  assert.ok(tools.every((tool) => !tool.installCommand));
  assert.match(tools[0]!.installHint, /https:\/\/brew\.sh/);
});
