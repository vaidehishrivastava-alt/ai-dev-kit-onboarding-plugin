export const PRE_COMMIT_TEMPLATE = `# Pre-commit hooks — safety net for both agents and humans.
# Install: pip install pre-commit && pre-commit install
# Run all: pre-commit run --all-files
# Skip (emergency): git commit --no-verify
#
# Update the file-matching patterns below to match your repository layout.
# These hooks are a generic starting point; add or remove groups to match your stack.

repos:
  # ── Python linting (service + workers) ──────────────
  - repo: https://github.com/astral-sh/ruff-pre-commit
    rev: v0.8.6
    hooks:
      - id: ruff
        args: [--fix]
        files: ^codebase/(<service>/service|<lambdas-or-workers>)/
      - id: ruff-format
        files: ^codebase/(<service>/service|<lambdas-or-workers>)/

  # ── TypeScript typecheck ────────────────────────────
  - repo: local
    hooks:
      - id: tsc-check
        name: TypeScript typecheck
        entry: bash -c 'cd codebase/<service>/ui && npx tsc --noEmit'
        language: system
        files: ^codebase/<service>/ui/src/.*\\.(ts|tsx)$
        pass_filenames: false

  # ── Terraform ───────────────────────────────────────
  - repo: https://github.com/antonbabenko/pre-commit-terraform
    rev: v1.96.3
    hooks:
      - id: terraform_fmt
        files: ^codebase/<iac-repo-prefix>
      - id: terraform_validate
        files: ^codebase/<iac-repo-prefix>

  # ── General hygiene ─────────────────────────────────
  - repo: https://github.com/pre-commit/pre-commit-hooks
    rev: v5.0.0
    hooks:
      - id: trailing-whitespace
      - id: end-of-file-fixer
      - id: check-yaml
      - id: detect-private-key
      - id: no-commit-to-branch
        args: [--branch, main, --branch, master]
`;
