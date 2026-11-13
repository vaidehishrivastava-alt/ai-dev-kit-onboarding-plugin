import { createTwoFilesPatch } from "diff";
import * as vscode from "vscode";
import {
  hashContent,
  parseCodeowners,
  validateCodeowners,
} from "./codeowners";
import { CODEOWNERS_TEMPLATE } from "./codeownersTemplate";
import {
  buildPreCommitContent,
  parsePreCommitValues,
  type PreCommitValues,
} from "./preCommit";
import { parseSensorRows, replaceSensorRows, type SensorRow } from "./sensors";
import { assertNoSymlinkPath } from "./workspacePaths";
import {
  readReposConfig,
  type ReposConfig,
} from "./repos";
import { validateReposConfig } from "./repoConfig";

export type OnboardingStatus = {
  path: string;
  exists: boolean;
  ruleCount: number;
};

export type CodeownersPreview = {
  path: string;
  currentHash: string;
  currentExists: boolean;
  proposedHash: string;
  customized: boolean;
  unifiedDiff: string;
};

async function readWorkspaceFile(root: vscode.Uri, relPath: string): Promise<string | null> {
  await assertNoSymlinkPath(root, relPath);
  const uri = vscode.Uri.joinPath(root, relPath);
  let stat: vscode.FileStat;
  try {
    stat = await vscode.workspace.fs.stat(uri);
  } catch (error) {
    if (error instanceof vscode.FileSystemError && error.code === "FileNotFound") return null;
    throw error;
  }

  if (stat.type & vscode.FileType.SymbolicLink) {
    throw new Error(`${relPath} is a symbolic link. Replace it with a regular file before using this wizard.`);
  }

  const data = await vscode.workspace.fs.readFile(uri);
  return Buffer.from(data).toString("utf8");
}

async function previewWorkspaceFile(
  root: vscode.Uri,
  relPath: string,
  proposed: string,
): Promise<CodeownersPreview> {
  const currentValue = await readWorkspaceFile(root, relPath);
  const exists = currentValue !== null;
  const current = currentValue ?? "";

  return {
    path: relPath,
    currentHash: hashContent(current),
    currentExists: exists,
    proposedHash: hashContent(proposed),
    customized: exists,
    unifiedDiff: createTwoFilesPatch(
      exists ? `current/${relPath}` : `new/${relPath}`,
      `proposed/${relPath}`,
      current,
      proposed,
      "",
      "",
      { context: 3 },
    ),
  };
}

async function writeWorkspaceFile(
  root: vscode.Uri,
  relPath: string,
  proposed: string,
  confirmedHash: string,
  confirmedExists: boolean,
  confirmedProposedHash: string,
): Promise<{ backupPath?: string }> {
  if (hashContent(proposed) !== confirmedProposedHash) {
    throw new Error("The content differs from the preview. Preview the changes again before saving.");
  }

  const uri = vscode.Uri.joinPath(root, relPath);
  const currentValue = await readWorkspaceFile(root, relPath);
  const current = currentValue ?? "";
  if ((currentValue !== null) !== confirmedExists || hashContent(current) !== confirmedHash) {
    throw new Error(`${relPath} changed after the preview. Preview the changes again before saving.`);
  }

  const action = await vscode.window.showWarningMessage(
    confirmedExists
      ? `Replace ${relPath}? A timestamped backup will be created before writing.`
      : `Create ${relPath} with the previewed content?`,
    { modal: true },
    confirmedExists ? "Back up and write" : "Write file",
  );
  if (!action) throw new Error("Write cancelled.");

  const currentAfterConfirmation = await readWorkspaceFile(root, relPath);
  if (
    (currentAfterConfirmation !== null) !== confirmedExists ||
    hashContent(currentAfterConfirmation ?? "") !== confirmedHash
  ) {
    throw new Error(`${relPath} changed while confirmation was open. Preview the changes again.`);
  }

  let backupPath: string | undefined;
  if (currentAfterConfirmation !== null) {
    const timestamp = new Date().toISOString().replaceAll(":", "-");
    const backupRelPath = `${relPath}.bak-${timestamp}`;
    await assertNoSymlinkPath(root, backupRelPath);
    const backupUri = vscode.Uri.joinPath(root, backupRelPath);
    await vscode.workspace.fs.copy(uri, backupUri, { overwrite: false });
    backupPath = vscode.workspace.asRelativePath(backupUri, false);
  }

  await assertNoSymlinkPath(root, relPath);
  await vscode.workspace.fs.writeFile(uri, Buffer.from(proposed, "utf8"));
  return { backupPath };
}

export async function getOnboardingData(root: vscode.Uri): Promise<{
  status: OnboardingStatus;
  content: string;
}> {
  const content = await readWorkspaceFile(root, "CODEOWNERS");
  const exists = content !== null;
  return {
    status: {
      path: "CODEOWNERS",
      exists,
      ruleCount: parseCodeowners(content ?? "").length,
    },
    content: content ?? CODEOWNERS_TEMPLATE,
  };
}

export async function previewCodeowners(
  root: vscode.Uri,
  proposed: string,
): Promise<CodeownersPreview> {
  return previewWorkspaceFile(root, "CODEOWNERS", proposed);
}

export async function writeCodeowners(
  root: vscode.Uri,
  proposed: string,
  confirmedHash: string,
  confirmedExists: boolean,
  confirmedProposedHash: string,
): Promise<{ backupPath?: string }> {
  const validationError = validateCodeowners(proposed);
  if (validationError) throw new Error(validationError);
  return writeWorkspaceFile(
    root,
    "CODEOWNERS",
    proposed,
    confirmedHash,
    confirmedExists,
    confirmedProposedHash,
  );
}

export async function getPreCommitData(root: vscode.Uri): Promise<{
  status: { path: string; exists: boolean };
  values: PreCommitValues;
}> {
  const content = await readWorkspaceFile(root, ".pre-commit-config.yaml");
  return {
    status: { path: ".pre-commit-config.yaml", exists: content !== null },
    values: parsePreCommitValues(content ?? ""),
  };
}

export async function previewPreCommit(
  root: vscode.Uri,
  values: PreCommitValues,
): Promise<CodeownersPreview> {
  return previewWorkspaceFile(root, ".pre-commit-config.yaml", buildPreCommitContent(values));
}

export async function writePreCommit(
  root: vscode.Uri,
  values: PreCommitValues,
  confirmedHash: string,
  confirmedExists: boolean,
  confirmedProposedHash: string,
): Promise<{ backupPath?: string }> {
  const proposed = buildPreCommitContent(values);
  return writeWorkspaceFile(
    root,
    ".pre-commit-config.yaml",
    proposed,
    confirmedHash,
    confirmedExists,
    confirmedProposedHash,
  );
}

export async function getReposData(root: vscode.Uri): Promise<{
  config: ReposConfig | null;
}> {
  return { config: await readReposConfig(root) };
}

export async function previewRepos(
  root: vscode.Uri,
  config: unknown,
): Promise<CodeownersPreview> {
  const validated = validateReposConfig(config);
  const proposed = `${JSON.stringify(validated, null, 2)}\n`;
  return previewWorkspaceFile(root, "config/repos.json", proposed);
}

export async function writeRepos(
  root: vscode.Uri,
  config: unknown,
  confirmedHash: string,
  confirmedExists: boolean,
  confirmedProposedHash: string,
): Promise<{ backupPath?: string }> {
  const validated = validateReposConfig(config);
  return writeWorkspaceFile(
    root,
    "config/repos.json",
    `${JSON.stringify(validated, null, 2)}\n`,
    confirmedHash,
    confirmedExists,
    confirmedProposedHash,
  );
}

export async function getSensorData(root: vscode.Uri): Promise<{
  exists: boolean;
  rows: SensorRow[];
}> {
  const content = await readWorkspaceFile(root, ".github/instructions/global.instructions.md");
  if (content === null) {
    throw new Error(".github/instructions/global.instructions.md does not exist in this workspace.");
  }
  return {
    exists: true,
    rows: parseSensorRows(content),
  };
}

export async function previewSensors(
  root: vscode.Uri,
  rows: SensorRow[],
): Promise<CodeownersPreview> {
  const relPath = ".github/instructions/global.instructions.md";
  const current = await readWorkspaceFile(root, relPath);
  if (current === null) throw new Error(`${relPath} does not exist in this workspace.`);
  return previewWorkspaceFile(root, relPath, replaceSensorRows(current, rows));
}

export async function writeSensors(
  root: vscode.Uri,
  rows: SensorRow[],
  confirmedHash: string,
  confirmedExists: boolean,
  confirmedProposedHash: string,
): Promise<{ backupPath?: string }> {
  const relPath = ".github/instructions/global.instructions.md";
  const current = await readWorkspaceFile(root, relPath);
  if (current === null) throw new Error(`${relPath} does not exist in this workspace.`);
  return writeWorkspaceFile(
    root,
    relPath,
    replaceSensorRows(current, rows),
    confirmedHash,
    confirmedExists,
    confirmedProposedHash,
  );
}
