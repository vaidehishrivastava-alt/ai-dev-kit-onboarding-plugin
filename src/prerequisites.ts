import { execFileSync } from "node:child_process";

export type Prerequisite = {
  id: string;
  label: string;
  installHint: string;
  installed: boolean;
  installCommand?: string;
};

type CommandRunner = (command: string, args: string[]) => boolean;

const REQUIRED_TOOLS = [
  { id: "git", label: "Git", command: "git", installHint: "Install Git and make sure it is on PATH.", brewPackage: "git" },
  { id: "node", label: "Node.js", command: "node", installHint: "Install Node.js and make sure it is on PATH.", brewPackage: "node" },
  { id: "python3", label: "Python 3", command: "python3", installHint: "Install Python 3 and make sure `python3` is on PATH.", brewPackage: "python" },
  { id: "gh", label: "GitHub CLI (gh)", command: "gh", installHint: "Install GitHub CLI and make sure `gh` is on PATH.", brewPackage: "gh" },
  { id: "pre-commit", label: "pre-commit", command: "pre-commit", installHint: "Install pre-commit and make sure it is on PATH.", brewPackage: "pre-commit" },
] as const;

const COPILOT_TOOL = {
  id: "copilot",
  label: "GitHub Copilot CLI",
  command: "copilot",
  installHint: "Install the GitHub Copilot CLI, either as `copilot` or the `gh copilot` extension.",
  brewPackage: "--cask copilot-cli",
} as const;

function runCommand(command: string, args: string[]): boolean {
  try {
    execFileSync(command, args, { stdio: "ignore", timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

function commandExists(command: string, runner: CommandRunner, platform: NodeJS.Platform): boolean {
  const locator = platform === "win32" ? "where.exe" : "which";
  return runner(locator, [command]);
}

function findHomebrew(runner: CommandRunner, platform: NodeJS.Platform): string | undefined {
  if (platform !== "darwin") return undefined;
  if (runner("/opt/homebrew/bin/brew", ["--version"])) return "/opt/homebrew/bin/brew";
  if (runner("/usr/local/bin/brew", ["--version"])) return "/usr/local/bin/brew";
  return runner("which", ["brew"]) ? "brew" : undefined;
}

function getToolInstallCommand(
  id: string,
  brewCommand: string | undefined,
): string | undefined {
  if (!brewCommand) return undefined;
  const tool = REQUIRED_TOOLS.find((entry) => entry.id === id);
  if (tool) return `${brewCommand} install ${tool.brewPackage}`;
  if (id === COPILOT_TOOL.id) return `${brewCommand} install ${COPILOT_TOOL.brewPackage}`;
  return undefined;
}

export function getPrerequisiteInstallCommand(
  id: string,
  platform: NodeJS.Platform = process.platform,
  brewCommand = findHomebrew(runCommand, platform),
): string | undefined {
  if (platform !== "darwin") return undefined;
  return getToolInstallCommand(id, brewCommand);
}

export function checkPrerequisites(
  runner: CommandRunner = runCommand,
  platform: NodeJS.Platform = process.platform,
): Prerequisite[] {
  const brewCommand = findHomebrew(runner, platform);
  const tools: Prerequisite[] = REQUIRED_TOOLS.map((tool) => {
    const installed = commandExists(tool.command, runner, platform);
    return {
      id: tool.id,
      label: tool.label,
      installHint: brewCommand
        ? `Install with Homebrew: ${tool.brewPackage}.`
        : platform === "darwin"
          ? `${tool.installHint} Install Homebrew from https://brew.sh to enable one-click installation.`
          : tool.installHint,
      installed,
      ...(!installed && brewCommand
        ? { installCommand: getToolInstallCommand(tool.id, brewCommand) }
        : {}),
    };
  });
  const hasCopilotCli =
    commandExists("copilot", runner, platform) ||
    (tools.find((tool) => tool.id === "gh")?.installed === true &&
      runner("gh", ["copilot", "--version"]));

  tools.push({
    ...COPILOT_TOOL,
    installHint: brewCommand
      ? "Install GitHub Copilot CLI with Homebrew."
      : platform === "darwin"
        ? `${COPILOT_TOOL.installHint} Install Homebrew from https://brew.sh to enable one-click installation.`
        : COPILOT_TOOL.installHint,
    installed: hasCopilotCli,
    ...(!hasCopilotCli && brewCommand
      ? { installCommand: getToolInstallCommand(COPILOT_TOOL.id, brewCommand) }
      : {}),
  });
  return tools;
}
