import * as vscode from "vscode";
import { randomBytes } from "node:crypto";
import path from "node:path";
import {
  getReposData,
  getSensorData,
  getPreCommitData,
  getOnboardingData,
  previewCodeowners,
  previewPreCommit,
  previewRepos,
  previewSensors,
  writeCodeowners,
  writePreCommit,
  writeRepos,
  writeSensors,
} from "./onboarding";
import type { PreCommitValues } from "./preCommit";
import { checkPrerequisites, getPrerequisiteInstallCommand } from "./prerequisites";
import { isProfileAnswers, type ProfileAnswers } from "./profile";
import { cloneRepos, listGithubRepos, type ReposConfig } from "./repos";
import type { SensorRow } from "./sensors";
import {
  getJiraData,
  previewJira,
  writeJira,
  type JiraValues,
} from "./jira";

type WebviewRequest = {
  type: string;
  requestId?: string;
  content?: string;
  currentHash?: string;
  currentExists?: boolean;
  proposedHash?: string;
  values?: unknown;
  config?: unknown;
  rows?: unknown;
  org?: string;
  toolId?: string;
  profile?: unknown;
  confirmations?: unknown;
};

async function selectWorkspace(): Promise<vscode.WorkspaceFolder | undefined> {
  const folders = vscode.workspace.workspaceFolders ?? [];
  if (folders.length === 1) return folders[0];
  if (folders.length > 1) {
    const selected = await vscode.window.showQuickPick(
      folders.map((folder) => ({
        label: folder.name,
        description: folder.uri.fsPath,
        folder,
      })),
      { placeHolder: "Choose the workspace to configure" },
    );
    return selected?.folder;
  }

  const selected = await vscode.window.showOpenDialog({
    canSelectFiles: false,
    canSelectFolders: true,
    canSelectMany: false,
    openLabel: "Open workspace folder",
  });
  if (!selected?.[0]) return undefined;
  return {
    uri: selected[0],
    name: path.basename(selected[0].fsPath) || "Workspace",
    index: 0,
  };
}

function getWebviewHtml(webview: vscode.Webview, extensionUri: vscode.Uri): string {
  const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, "dist", "webview.js"));
  const nonce = randomBytes(16).toString("hex");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline';">
  <title>AI Dev Kit Onboarding</title>
</head>
<body>
  <div id="root"></div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
}

function isRequest(value: unknown): value is WebviewRequest {
  if (!value || typeof value !== "object") return false;
  const message = value as Record<string, unknown>;
  return (
    typeof message.type === "string" &&
    (message.requestId === undefined || typeof message.requestId === "string") &&
    (message.content === undefined || typeof message.content === "string") &&
    (message.currentHash === undefined || typeof message.currentHash === "string") &&
    (message.currentExists === undefined || typeof message.currentExists === "boolean") &&
    (message.proposedHash === undefined || typeof message.proposedHash === "string") &&
    (message.org === undefined || typeof message.org === "string") &&
    (message.toolId === undefined || typeof message.toolId === "string")
  );
}

function isPreCommitValues(value: unknown): value is PreCommitValues {
  if (!value || typeof value !== "object") return false;
  const values = value as Record<string, unknown>;
  return (
    typeof values.serviceDir === "string" &&
    typeof values.workersGlob === "string" &&
    typeof values.iacPrefix === "string"
  );
}

function isSensorRows(value: unknown): value is SensorRow[] {
  return Array.isArray(value) && value.every((row) =>
    row &&
    typeof row === "object" &&
    typeof row.pattern === "string" &&
    typeof row.command === "string" &&
    typeof row.cwd === "string"
  );
}

function isJiraValues(value: unknown): value is JiraValues {
  if (!value || typeof value !== "object") return false;
  const values = value as Record<string, unknown>;
  return ["baseUrl", "email", "apiToken", "boardId", "projectKey"]
    .every((key) => typeof values[key] === "string");
}

function isJiraConfirmations(
  value: unknown,
): value is Array<{ relPath: string; currentHash: string; proposedHash: string; exists: boolean }> {
  return Array.isArray(value) && value.every((entry) =>
    entry &&
    typeof entry === "object" &&
    typeof entry.relPath === "string" &&
    typeof entry.currentHash === "string" &&
    typeof entry.proposedHash === "string" &&
    typeof entry.exists === "boolean"
  );
}

async function handleMessage(
  panel: vscode.WebviewPanel,
  root: vscode.Uri,
  context: vscode.ExtensionContext,
  message: WebviewRequest,
): Promise<void> {
  if (!message.requestId) return;

  try {
    let result: unknown;
    switch (message.type) {
      case "checkPrerequisites":
        result = checkPrerequisites();
        break;
      case "installPrerequisite": {
        if (typeof message.toolId !== "string") throw new Error("Choose a prerequisite to install.");
        const command = getPrerequisiteInstallCommand(message.toolId);
        if (!command) {
          throw new Error("One-click installation is only available on macOS when Homebrew is installed.");
        }
        const labels: Record<string, string> = {
          git: "Git",
          node: "Node.js",
          python3: "Python 3",
          gh: "GitHub CLI",
          "pre-commit": "pre-commit",
          copilot: "GitHub Copilot CLI",
        };
        const label = labels[message.toolId];
        if (!label) throw new Error("Unknown prerequisite.");
        const action = await vscode.window.showWarningMessage(
          `Install ${label} with Homebrew? The command will run in a visible integrated terminal.`,
          { modal: true },
          `Install ${label}`,
        );
        if (!action) throw new Error("Installation cancelled.");
        const terminal = vscode.window.createTerminal({
          name: `AI Dev Kit: Install ${label}`,
        });
        terminal.show(true);
        terminal.sendText(command, true);
        result = { message: `Started installing ${label} in the integrated terminal. Check again after the command finishes.` };
        break;
      }
      case "getProfile":
        result = context.workspaceState.get("profileAnswers", null);
        break;
      case "saveProfile":
        if (!isProfileAnswers(message.profile)) throw new Error("Stack questionnaire answers are invalid.");
        await context.workspaceState.update("profileAnswers", message.profile);
        result = message.profile;
        break;
      case "listGithubRepos":
        if (typeof message.org !== "string") throw new Error("GitHub organization is required.");
        result = await listGithubRepos(message.org);
        break;
      case "getReposData":
        result = await getReposData(root);
        break;
      case "getSensorData":
        result = await getSensorData(root);
        break;
      case "getJiraData":
        result = await getJiraData(root, context.secrets);
        break;
      case "previewJira":
        if (!isJiraValues(message.values)) throw new Error("Jira settings are invalid.");
        result = await previewJira(root, context.secrets, message.values);
        break;
      case "writeJira":
        if (!isJiraValues(message.values) || !isJiraConfirmations(message.confirmations)) {
          throw new Error("Preview all Jira settings before writing.");
        }
        result = await writeJira(root, context.secrets, message.values, message.confirmations);
        break;
      case "getOnboardingData":
        result = await getOnboardingData(root);
        break;
      case "getPreCommitData":
        result = await getPreCommitData(root);
        break;
      case "previewCodeowners":
        if (typeof message.content !== "string") throw new Error("CODEOWNERS content is required.");
        result = await previewCodeowners(root, message.content);
        break;
      case "previewPreCommit":
        if (!isPreCommitValues(message.values)) throw new Error("Pre-commit settings are invalid.");
        result = await previewPreCommit(root, message.values);
        break;
      case "previewRepos":
        result = await previewRepos(root, message.config);
        break;
      case "previewSensors":
        if (!isSensorRows(message.rows)) throw new Error("Sensor rows are invalid.");
        result = await previewSensors(root, message.rows);
        break;
      case "writeCodeowners":
      case "writePreCommit":
      case "writeRepos":
      case "writeSensors":
        if (
          typeof message.currentHash !== "string" ||
          typeof message.currentExists !== "boolean" ||
          typeof message.proposedHash !== "string"
        ) {
          throw new Error("A previewed file and its hashes are required.");
        }
        if (message.type === "writeCodeowners") {
          if (typeof message.content !== "string") throw new Error("CODEOWNERS content is required.");
          result = await writeCodeowners(
            root,
            message.content,
            message.currentHash,
            message.currentExists,
            message.proposedHash,
          );
        } else if (message.type === "writePreCommit") {
          if (!isPreCommitValues(message.values)) throw new Error("Pre-commit settings are invalid.");
          result = await writePreCommit(
            root,
            message.values,
            message.currentHash,
            message.currentExists,
            message.proposedHash,
          );
        } else if (message.type === "writeRepos") {
          result = await writeRepos(
            root,
            message.config,
            message.currentHash,
            message.currentExists,
            message.proposedHash,
          );
        } else {
          if (!isSensorRows(message.rows)) throw new Error("Sensor rows are invalid.");
          result = await writeSensors(
            root,
            message.rows,
            message.currentHash,
            message.currentExists,
            message.proposedHash,
          );
        }
        break;
      case "cloneRepos": {
        if (!message.config || typeof message.config !== "object") {
          throw new Error("Save a valid repository configuration before cloning.");
        }
        const action = await vscode.window.showWarningMessage(
          "Clone selected GitHub repositories into codebase/? Existing folders will be skipped.",
          { modal: true },
          "Clone selected repos",
        );
        if (!action) throw new Error("Clone cancelled.");
        const reposConfig = message.config as ReposConfig;
        result = await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: "Cloning selected repositories",
            cancellable: false,
          },
          () => cloneRepos(root, reposConfig),
        );
        break;
      }
      case "installPreCommit": {
        const action = await vscode.window.showWarningMessage(
          "Run `python3 -m pip install pre-commit` followed by `pre-commit install` in the selected workspace?",
          { modal: true },
          "Open terminal and run",
        );
        if (!action) throw new Error("Pre-commit installation cancelled.");
        const terminal = vscode.window.createTerminal({
          name: "AI Dev Kit: Install pre-commit",
          cwd: root.fsPath,
        });
        terminal.show(true);
        terminal.sendText("python3 -m pip install pre-commit && pre-commit install", true);
        result = { message: "Installation command opened in the integrated terminal." };
        break;
      }
      default:
        throw new Error(`Unknown onboarding action: ${message.type}`);
    }
    await panel.webview.postMessage({ type: "response", requestId: message.requestId, result });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    await panel.webview.postMessage({
      type: "response",
      requestId: message.requestId,
      error: errorMessage,
    });
  }
}

export function activate(context: vscode.ExtensionContext): void {
  const openCommand = vscode.commands.registerCommand("aiDevKitOnboarding.open", async () => {
    const folder = await selectWorkspace();
    if (!folder) {
      await vscode.window.showInformationMessage("Open or select a workspace folder to configure.");
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      "aiDevKitOnboarding",
      "AI Dev Kit Onboarding",
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, "dist")],
      },
    );
    panel.webview.html = getWebviewHtml(panel.webview, context.extensionUri);
    panel.webview.onDidReceiveMessage((message: unknown) => {
      if (!isRequest(message)) {
        void vscode.window.showErrorMessage("Received an invalid onboarding request from the webview.");
        return;
      }
      void handleMessage(panel, folder.uri, context, message);
    });
  });

  context.subscriptions.push(openCommand);
}

export function deactivate(): void {}
