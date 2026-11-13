import { execFileSync } from "node:child_process";

export type Prerequisite = {
  id: string;
  label: string;
  installHint: string;
  installed: boolean;
};

type CommandRunner = (command: string, args: string[]) => boolean;

const REQUIRED_TOOLS = [
  { id: "git", label: "Git", command: "git", installHint: "Install Git and make sure it is on PATH." },
  { id: "node", label: "Node.js", command: "node", installHint: "Install Node.js and make sure it is on PATH." },
  { id: "python3", label: "Python 3", command: "python3", installHint: "Install Python 3 and make sure `python3` is on PATH." },
  { id: "gh", label: "GitHub CLI (gh)", command: "gh", installHint: "Install GitHub CLI and make sure `gh` is on PATH." },
  { id: "pre-commit", label: "pre-commit", command: "pre-commit", installHint: "Install pre-commit and make sure it is on PATH." },
] as const;

function runCommand(command: string, args: string[]): boolean {
  try {
    execFileSync(command, args, { stdio: "ignore", timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

function commandExists(command: string, runner: CommandRunner): boolean {
  const locator = process.platform === "win32" ? "where.exe" : "which";
  return runner(locator, [command]);
}

export function checkPrerequisites(runner: CommandRunner = runCommand): Prerequisite[] {
  const tools: Prerequisite[] = REQUIRED_TOOLS.map((tool) => ({
    id: tool.id,
    label: tool.label,
    installHint: tool.installHint,
    installed: commandExists(tool.command, runner),
  }));
  const hasCopilotCli =
    commandExists("copilot", runner) ||
    (tools.find((tool) => tool.id === "gh")?.installed === true &&
      runner("gh", ["copilot", "--version"]));

  tools.push({
    id: "copilot",
    label: "GitHub Copilot CLI",
    installHint: "Install the GitHub Copilot CLI, either as `copilot` or the `gh copilot` extension.",
    installed: hasCopilotCli,
  });
  return tools;
}
