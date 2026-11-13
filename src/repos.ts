import { execFile } from "node:child_process";
import { promisify } from "node:util";
import * as vscode from "vscode";
import { validateReposConfig } from "./repoConfig";
import type { ReposConfig } from "./repoConfig";
import { assertNoSymlinkPath } from "./workspacePaths";

const execFileAsync = promisify(execFile);

export type { ReposConfig } from "./repoConfig";
export type GithubRepo = { name: string; visibility: string };

export async function listGithubRepos(orgValue: string): Promise<GithubRepo[]> {
  const org = orgValue.trim();
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(org)) {
    throw new Error("Enter a valid GitHub organization or username.");
  }
  try {
    const { stdout } = await execFileAsync(
      "gh",
      ["repo", "list", org, "--limit", "300", "--json", "name,visibility,isArchived"],
      { timeout: 20_000 },
    );
    const repos = JSON.parse(stdout) as Array<{
      name: string;
      visibility: string;
      isArchived: boolean;
    }>;
    return repos.filter((repo) => !repo.isArchived).map(({ name, visibility }) => ({ name, visibility }));
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not load repos via gh. Check that GitHub CLI is installed and authenticated. ${detail}`);
  }
}

export async function readReposConfig(root: vscode.Uri): Promise<ReposConfig | null> {
  await assertNoSymlinkPath(root, "config/repos.json");
  const uri = vscode.Uri.joinPath(root, "config/repos.json");
  try {
    const raw = Buffer.from(await vscode.workspace.fs.readFile(uri)).toString("utf8");
    const parsed = JSON.parse(raw) as ReposConfig;
    try {
      return validateReposConfig(parsed);
    } catch {
      return null;
    }
  } catch (error) {
    if (error instanceof vscode.FileSystemError && error.code === "FileNotFound") return null;
    if (error instanceof SyntaxError) throw new Error("config/repos.json contains invalid JSON.");
    throw error;
  }
}

export async function cloneRepos(root: vscode.Uri, config: ReposConfig): Promise<string[]> {
  const validated = validateReposConfig(config);
  const messages: string[] = [];

  for (const repo of validated.repos) {
    const relativeDirectory = repo.tier === "worker"
      ? `codebase/workers/${repo.name}`
      : `codebase/${repo.name}`;
    await assertNoSymlinkPath(root, relativeDirectory);
    const destination = vscode.Uri.joinPath(root, relativeDirectory);
    try {
      const stat = await vscode.workspace.fs.stat(destination);
      if (!(stat.type & vscode.FileType.Directory)) {
        messages.push(`${relativeDirectory}: path exists but is not a directory; skipped.`);
        continue;
      }
      messages.push(`${relativeDirectory}: directory already exists; skipped.`);
      continue;
    } catch (error) {
      if (!(error instanceof vscode.FileSystemError) || error.code !== "FileNotFound") throw error;
    }

    const parent = repo.tier === "worker"
      ? vscode.Uri.joinPath(root, "codebase/workers")
      : vscode.Uri.joinPath(root, "codebase");
    await assertNoSymlinkPath(root, relativeDirectory);
    await vscode.workspace.fs.createDirectory(parent);
    await assertNoSymlinkPath(root, relativeDirectory);
    const cloneUrl = validated.github.protocol === "ssh"
      ? `git@github.com:${validated.github.org}/${repo.name}.git`
      : `https://github.com/${validated.github.org}/${repo.name}.git`;

    try {
      await execFileAsync("git", ["clone", cloneUrl, destination.fsPath], { timeout: 300_000 });
      messages.push(`${relativeDirectory}: cloned successfully.`);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      messages.push(`${relativeDirectory}: clone failed — ${detail}`);
    }
  }

  return messages;
}
