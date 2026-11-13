# AI Dev Kit Onboarding for VS Code

This extension targets the workspace selected when it opens and supports the main onboarding
setup flow:

- **Prerequisites** — Check for Git, Node.js, Python 3, GitHub CLI, pre-commit, and the GitHub
  Copilot CLI. On macOS with Homebrew detected, missing tools have per-tool Install buttons. Each
  button asks for confirmation and runs the fixed Homebrew command in a visible terminal.
  Windows/Linux and macOS without Homebrew continue to show install guidance.
- **Stack questionnaire** — Save stack answers in VS Code workspace state and use the Jira answer
  to show the optional Jira step.
- **Repositories** — List repositories through authenticated `gh`, assign core/worker tiers, preview
  and save `config/repos.json`, then clone selected repos using SSH or HTTPS. Existing directories
  are skipped.
- **CODEOWNERS** — Edit ownership rules, preview a unified diff, and confirm the write. Existing
  files are backed up before replacement.
- **Pre-commit** — Run the hook installation command in a visible integrated terminal, then set the
  service, optional worker, and optional IaC directory names used by the starter hooks. Preview
  the full `.pre-commit-config.yaml` replacement before confirming; custom hooks in an existing
  file are replaced by the starter template.
- **Sensor Dispatch Table** — Edit rows inside the existing table anchors in
  `.github/instructions/global.instructions.md`; the surrounding document is preserved.
- **Jira (optional)** — When Jira is selected in the questionnaire, configure credentials and
  board/project IDs. The preview redacts the token. The token is saved in VS Code SecretStorage and
  the workspace `.env` file so the existing Python client can use it. The extension requires `.env`
  to be Git-ignored and refuses to write credentials if `.env` is tracked. Existing `.env` files
  are not backed up, to avoid creating an unignored plaintext copy of the token.

The extension host owns filesystem access. The webview can request only the supported onboarding
actions; it cannot provide arbitrary file paths or shell commands. Existing symbolic links in
workspace paths are rejected rather than followed for reads, writes, backups, or cloning.

## Develop

Use Node.js 20 or newer.

```bash
npm install
npm run compile
npm test
```

Open this folder in VS Code and press **F5** to launch the Extension Development Host. Run
**AI Dev Kit: Open Onboarding** from the Command Palette.

## Package

```bash
npm run package
```

The resulting `.vsix` can be installed locally from the VS Code command
**Extensions: Install from VSIX...**.

## Release

Push a `vX.Y.Z` tag matching the `version` in `package.json` to run the GitHub Actions release
workflow. It verifies the tag, runs tests and compilation, packages the extension, and attaches
`ai-dev-kit-onboarding-X.Y.Z.vsix` to a GitHub Release. The workflow needs the repository's standard
`GITHUB_TOKEN` permissions to create releases.
