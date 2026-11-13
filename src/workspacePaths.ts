import * as vscode from "vscode";
import { assertPathHasNoSymlinks } from "./workspacePathGuard";

export async function assertNoSymlinkPath(root: vscode.Uri, relPath: string): Promise<void> {
  await assertPathHasNoSymlinks(root, relPath, {
    joinPath: (base, segment) => vscode.Uri.joinPath(base, segment),
    stat: (uri) => vscode.workspace.fs.stat(uri),
    isNotFound: (error) => error instanceof vscode.FileSystemError && error.code === "FileNotFound",
    isSymbolicLink: (stat) => Boolean(stat.type & vscode.FileType.SymbolicLink),
    isDirectory: (stat) => Boolean(stat.type & vscode.FileType.Directory),
  });
}
