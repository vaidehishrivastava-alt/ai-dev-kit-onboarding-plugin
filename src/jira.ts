import { createTwoFilesPatch } from "diff";
import { execFileSync } from "node:child_process";
import * as vscode from "vscode";
import { hashContent } from "./codeowners";
import { redactSecrets } from "./redactSecrets";
import { assertNoSymlinkPath } from "./workspacePaths";

export type JiraValues = {
  baseUrl: string;
  email: string;
  apiToken: string;
  boardId: string;
  projectKey: string;
};

type JiraFile = {
  relPath: string;
  current: string;
  proposed: string;
  exists: boolean;
  currentHash: string;
  proposedHash: string;
  diff: string;
};

const JIRA_PATHS = [
  ".env",
  "atlassian_client/fetch_my_stories.py",
  "atlassian_client/fetch_sprint_stories.py",
] as const;

function parseEnv(content: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of content.split(/\r?\n/)) {
    const match = /^([A-Z_][A-Z0-9_]*)=(.*)$/.exec(line);
    if (match) values[match[1]!] = match[2] ?? "";
  }
  return values;
}

function upsertEnv(content: string, updates: Record<string, string>): string {
  const lines = content.split(/\r?\n/);
  const seen = new Set<string>();
  const next = lines.map((line) => {
    const match = /^([A-Z_][A-Z0-9_]*)=/.exec(line);
    if (match && Object.hasOwn(updates, match[1]!)) {
      seen.add(match[1]!);
      return `${match[1]}=${updates[match[1]!]}`;
    }
    return line;
  });
  const missing = Object.entries(updates).filter(([key]) => !seen.has(key));
  if (missing.length) {
    if (next.at(-1)?.trim()) next.push("");
    next.push("# Added by AI Dev Kit Onboarding");
    for (const [key, value] of missing) next.push(`${key}=${value}`);
  }
  return `${next.join("\n").replace(/\n{3,}/g, "\n\n").replace(/\n*$/, "")}\n`;
}

function replaceConstant(source: string, pattern: RegExp, replacement: string, label: string): string {
  if (!pattern.test(source)) throw new Error(`Could not find the ${label} setting in its Python file.`);
  return source.replace(pattern, replacement);
}

function validate(values: JiraValues): void {
  let url: URL;
  try {
    url = new URL(values.baseUrl);
  } catch {
    throw new Error("Enter a valid Jira Cloud URL, such as https://example.atlassian.net.");
  }
  if (url.protocol !== "https:" || !url.hostname.endsWith(".atlassian.net")) {
    throw new Error("Use an HTTPS Jira Cloud URL ending in .atlassian.net.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    throw new Error("Enter a valid Jira account email.");
  }
  if (values.apiToken && /[\r\n]/.test(values.apiToken)) {
    throw new Error("The API token cannot contain line breaks.");
  }
  if (!/^[1-9]\d*$/.test(values.boardId)) throw new Error("Enter a positive numeric Jira board ID.");
  if (!/^[A-Z][A-Z0-9_]{1,9}$/.test(values.projectKey)) {
    throw new Error("Enter a Jira project key using 2–10 uppercase letters, numbers, or underscores.");
  }
}

async function readFile(root: vscode.Uri, relPath: string): Promise<{ content: string; exists: boolean }> {
  await assertNoSymlinkPath(root, relPath);
  const uri = vscode.Uri.joinPath(root, relPath);
  try {
    const stat = await vscode.workspace.fs.stat(uri);
    if (stat.type & vscode.FileType.SymbolicLink) {
      throw new Error(`${relPath} is a symbolic link; replace it with a regular file before configuring Jira.`);
    }
    return {
      content: Buffer.from(await vscode.workspace.fs.readFile(uri)).toString("utf8"),
      exists: true,
    };
  } catch (error) {
    if (error instanceof vscode.FileSystemError && error.code === "FileNotFound") {
      if (relPath === ".env") return { content: "", exists: false };
      throw new Error(`${relPath} is missing from this workspace.`);
    }
    throw error;
  }
}

async function buildJiraFiles(
  root: vscode.Uri,
  values: JiraValues,
  storedToken = "",
): Promise<JiraFile[]> {
  validate(values);
  const [env, myStories, sprintStories] = await Promise.all(JIRA_PATHS.map((path) => readFile(root, path)));
  const envValues = parseEnv(env.content);
  const token = values.apiToken || envValues.JIRA_API_TOKEN || storedToken;
  if (!token) throw new Error("Enter an Atlassian API token or configure one in the workspace .env file.");

  const proposed = [
    upsertEnv(env.content, {
      DEV_EMAIL: values.email.trim(),
      JIRA_BASE_URL: values.baseUrl.trim().replace(/\/+$/, ""),
      JIRA_API_TOKEN: token,
    }),
    replaceConstant(
      replaceConstant(myStories.content, /^BOARD_ID = \d+.*$/m, `BOARD_ID = ${values.boardId}`, "board ID"),
      /^PROJECT = "[^"]*".*$/m,
      `PROJECT = "${values.projectKey}"`,
      "project key",
    ),
    replaceConstant(
      sprintStories.content,
      /^BOARD_ID = \d+.*$/m,
      `BOARD_ID = ${values.boardId}`,
      "board ID",
    ),
  ];

  return JIRA_PATHS.map((relPath, index) => {
    const current = [env.content, myStories.content, sprintStories.content][index]!;
    const next = proposed[index]!;
    const knownSecrets = [token, envValues.JIRA_API_TOKEN ?? "", storedToken];
    const currentForDiff = redactSecrets(current, knownSecrets);
    const proposedForDiff = redactSecrets(next, knownSecrets);
    return {
      relPath,
      current,
      proposed: next,
      exists: [env.exists, myStories.exists, sprintStories.exists][index]!,
      currentHash: hashContent(current),
      proposedHash: hashContent(next),
      diff: createTwoFilesPatch(
        `current/${relPath}`,
        `proposed/${relPath}`,
        currentForDiff,
        proposedForDiff,
        "",
        "",
        { context: 3 },
      ),
    };
  });
}

export async function getJiraData(
  root: vscode.Uri,
  secrets: vscode.SecretStorage,
): Promise<{ configured: boolean; values: Omit<JiraValues, "apiToken"> }> {
  const [env, myStories, sprintStories] = await Promise.all(JIRA_PATHS.map((path) => readFile(root, path)));
  const envValues = parseEnv(env.content);
  const boardId =
    /^BOARD_ID = (\d+)/m.exec(myStories.content)?.[1] ??
    /^BOARD_ID = (\d+)/m.exec(sprintStories.content)?.[1] ??
    "";
  const projectKey = /^PROJECT = "([^"]*)"/m.exec(myStories.content)?.[1] ?? "";
  const storedSecret = await secrets.get(`jira-token:${root.toString()}`);
  return {
    configured: Boolean(envValues.JIRA_API_TOKEN || storedSecret),
    values: {
      baseUrl: envValues.JIRA_BASE_URL ?? "",
      email: envValues.DEV_EMAIL ?? "",
      boardId,
      projectKey,
    },
  };
}

export async function previewJira(
  root: vscode.Uri,
  secrets: vscode.SecretStorage,
  values: JiraValues,
): Promise<{
  files: Array<Pick<JiraFile, "relPath" | "exists" | "currentHash" | "proposedHash" | "diff">>;
}> {
  const storedToken = await secrets.get(`jira-token:${root.toString()}`) ?? "";
  const files = await buildJiraFiles(root, values, storedToken);
  return {
    files: files.map(({ relPath, exists, currentHash, proposedHash, diff }) => ({
      relPath,
      exists,
      currentHash,
      proposedHash,
      diff,
    })),
  };
}

export async function writeJira(
  root: vscode.Uri,
  secrets: vscode.SecretStorage,
  values: JiraValues,
  confirmations: Array<{ relPath: string; currentHash: string; proposedHash: string; exists: boolean }>,
): Promise<{ backups: string[]; envBackupSkipped: boolean }> {
  const storedToken = await secrets.get(`jira-token:${root.toString()}`) ?? "";
  const files = await buildJiraFiles(root, values, storedToken);
  try {
    execFileSync("git", ["check-ignore", "-q", ".env"], {
      cwd: root.fsPath,
      stdio: "ignore",
    });
  } catch {
    throw new Error("Refusing to write Jira credentials: ensure .env is ignored by this workspace's Git repository first.");
  }
  let envIsTracked = false;
  try {
    execFileSync("git", ["ls-files", "--error-unmatch", ".env"], {
      cwd: root.fsPath,
      stdio: "ignore",
    });
    envIsTracked = true;
  } catch (error) {
    const status = (error as NodeJS.ErrnoException & { status?: number }).status;
    if (status !== 1) throw new Error("Could not verify whether .env is tracked by Git.");
  }
  if (envIsTracked) {
    throw new Error("Refusing to write Jira credentials because .env is already tracked by Git.");
  }
  if (confirmations.length !== files.length) throw new Error("Preview all Jira files again before writing.");
  for (const file of files) {
    const confirmation = confirmations.find((entry) => entry.relPath === file.relPath);
    if (
      !confirmation ||
      confirmation.currentHash !== file.currentHash ||
      confirmation.proposedHash !== file.proposedHash ||
      confirmation.exists !== file.exists
    ) {
      throw new Error(`${file.relPath} changed since preview. Preview the changes again.`);
    }
  }

  const action = await vscode.window.showWarningMessage(
    "Write Jira settings to .env and update the Jira board/project constants? The API token is stored in .env (gitignored) and VS Code SecretStorage; token values are redacted from the preview.",
    { modal: true },
    "Write Jira settings",
  );
  if (!action) throw new Error("Jira setup cancelled.");

  const backups: string[] = [];
  for (const file of files) {
    const path = vscode.Uri.joinPath(root, file.relPath);
    const current = await readFile(root, file.relPath);
    if (current.exists !== file.exists || hashContent(current.content) !== file.currentHash) {
      throw new Error(`${file.relPath} changed while confirmation was open. Preview again.`);
    }
  }
  const envFile = files.find((file) => file.relPath === ".env")!;
  const envBackupSkipped = envFile.exists;
  for (const file of [...files.filter((entry) => entry.relPath !== ".env"), envFile]) {
    await assertNoSymlinkPath(root, file.relPath);
    const target = vscode.Uri.joinPath(root, file.relPath);
    if (file.exists && file.relPath !== ".env") {
      const backupRelPath = `${file.relPath}.bak-${new Date().toISOString().replaceAll(":", "-")}`;
      await assertNoSymlinkPath(root, backupRelPath);
      const backup = vscode.Uri.joinPath(root, backupRelPath);
      await vscode.workspace.fs.copy(target, backup, { overwrite: false });
      backups.push(vscode.workspace.asRelativePath(backup, false));
    }
    await assertNoSymlinkPath(root, file.relPath);
    await vscode.workspace.fs.writeFile(target, Buffer.from(file.proposed, "utf8"));
  }

  await secrets.store(
    `jira-token:${root.toString()}`,
    values.apiToken || parseEnv(files[0]!.current).JIRA_API_TOKEN || storedToken,
  );
  return { backups, envBackupSkipped };
}
