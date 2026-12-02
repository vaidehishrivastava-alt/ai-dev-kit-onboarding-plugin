---
name: engineering-standards
description: "Apply organization-wide engineering standards as a flexible baseline when designing, implementing, or reviewing software changes across Python, React, APIs, serverless workloads, and related engineering practices."
argument-hint: "Task, changed files, or engineering area"
---

# Engineering Standards

Apply the organization's engineering standards as a practical baseline for software work. These standards are intended for varied projects and environments; they do not mandate a single architecture, repository layout, or toolchain.

## When to Use

- When designing, implementing, or reviewing software changes and the user asks to follow engineering standards.
- When a task concerns Python, React, APIs, serverless functions, logging, testing, security, or delivery practices covered here.
- When a repository or task explicitly references the organization-wide standards.

Do not invoke this skill to create, clone, relocate, or restructure a repository. It guides work in the existing project; it is not a project-scaffolding workflow.

## Precedence and Applicability

1. Follow the user's request and applicable repository instructions, specifications, and established patterns.
2. Treat broadly applicable standards below as the shared baseline.
3. Apply technology- or capability-specific practices only when relevant to the project. Recommendations such as preferred frameworks and tools are not mandates.
4. Preserve working project conventions unless there is a clear reason and approval to change them. Document meaningful deviations where appropriate.
5. Security, privacy, and safe handling of data remain important even when a section is labeled optional or technology-specific.

## Workspace and Change Boundaries

- Work only in the active repository or worktree and the files the user has asked you to change.
- Never create or clone a repository, switch to another repository, relocate project files, or write outside the active workspace unless the user explicitly requests that action and specifies the destination.
- First identify the repository root and the actual application root from the existing files, project configuration, and documentation; they may be different directories.
- If an existing repository has a `Container/` directory that contains its Python application, treat `Container/` as that application's root when locating Python source, tests, configuration, and documented commands. Do not create a separate repository or duplicate application outside it, or move its contents to the repository root.
- `Container/` is an example, not a required layout. If it is absent or the application lives elsewhere, follow the repository's actual structure instead; do not create or rename folders to match a generic template.
- Inspect relevant project instructions, code, tests, and conventions before editing. Make the smallest change that fully addresses the request.
- Ask for clarification before taking an action that would create a new project or materially change repository structure when the user has not specified the location or scope.

## General Engineering Practices

- Prefer simple, readable solutions over unnecessary abstraction. Keep modules and functions focused and reuse established patterns when appropriate.
- Make small, reviewable changes and design interfaces so components can evolve independently.
- Consider reliability, security, performance, and maintainability during design; avoid premature optimization.
- Make important assumptions and non-obvious decisions visible.
- Keep production code separate from tests and one-off scripts where the existing project structure supports it. Do not add layers or directories without a clear benefit.
- Keep environment-specific configuration out of application logic. Never commit secrets, credentials, or production data.

## Python

- Follow PEP 8; use descriptive `snake_case` names for modules, functions, and variables and `PascalCase` for classes.
- Prefer straightforward code, type hints for public interfaces and where they improve clarity, and docstrings/comments only when they explain purpose or non-obvious behavior.
- Keep functions focused, use context managers for resources that need cleanup, and handle expected errors explicitly. Avoid broad exception handling that hides failures.
- Apply DRY to meaningful repeated logic without introducing abstractions just to remove incidental duplication. Prefer KISS and YAGNI; use single-responsibility principles when they improve clarity and testability.
- Use test-driven development for new behavior and bug fixes where practical: write a failing test for the expected behavior, implement the smallest change that passes, then refactor with tests green.
- Separate request handling, business logic, and persistence where useful. Validate external input at service boundaries. Use the project's established validation and serialization tools; Pydantic is a sensible default for new Python APIs.
- FastAPI is a preferred option for new REST APIs when it fits project needs; do not replace an existing framework just to match this preference.
- For new Python projects, reasonable defaults include `pyproject.toml`, Ruff, pytest, mypy or Pyright, pre-commit, and pytest-cov. Prefer existing equivalent tools and avoid overlapping dependencies.

## React and TypeScript

- Build focused, reusable components; prefer function components and hooks for new React code.
- Keep component inputs explicit, choose state based on its scope and lifetime, and handle loading, empty, error, and success states.
- Use semantic HTML and accessible labels, keyboard interaction, and focus behavior.
- Prefer TypeScript for new React applications when supported; avoid `any` when a suitable type can be expressed.
- Use the project's existing formatter, linter, build, and test tools. Test meaningful user interactions and visible behavior; add end-to-end coverage for critical workflows when warranted.

## APIs, Integrations, and Contracts

- Define and validate clear request, response, and event schemas at service boundaries. Use resource-oriented routes, appropriate HTTP methods/status codes, and consistent error responses that do not expose internal details.
- Version new APIs explicitly, starting with `v1` (for example, `/api/v1/...`). Use a new version such as `v2` for breaking contract changes; document support and deprecation expectations. Do not migrate existing APIs as part of an unrelated change.
- Follow the OpenAPI specification and generate or maintain an OpenAPI description wherever practical and supported by project tooling.
- Prefer backward-compatible contract changes when consumers may deploy independently. Coordinate breaking changes with affected consumers.
- Use stable identifiers and explicit timestamps/time zones. For asynchronous integrations, account for duplicate delivery, ordering, retries, and poison messages.
- Set sensible timeouts for outbound calls and avoid coupling services to one another's internal database schemas.

## Serverless Python

- Keep handlers small and move reusable business logic into ordinary testable Python modules.
- Treat invocations as independent and design handlers to be idempotent where duplicate delivery or retries are possible.
- Validate events; configure timeouts, memory, concurrency, and retries deliberately. Retry only transient failures and consider dead-letter handling where supported.
- Use appropriate timeouts for external calls, keep startup and package size reasonable, and grant functions only the permissions they need.
- Store secrets in an approved secrets manager. Test event parsing, duplicate delivery, retries, and relevant failure paths.

## Logging, Monitoring, and Reliability

- Use the organization's supported logging platform and structured logs where appropriate.
- Include a structured `correlation_id` in logs and propagate the same ID across downstream service calls and asynchronous messages. Generate one at the system boundary if none is supplied; do not replace it independently in each component.
- Use a consistent transport mechanism, such as an `X-Correlation-ID` header, where applicable. Include useful context such as service, environment, and operation.
- Never log passwords, tokens, secrets, or sensitive personal/business data. Record errors with enough context to diagnose them without silently swallowing failures.
- Provide health/readiness checks, metrics, alerts, timeouts, and bounded retries as appropriate to the deployment and operational needs.

## Security, Testing, and Delivery

- Apply least privilege, validate untrusted input, use approved authentication, and do not implement custom cryptography.
- Keep dependencies reasonably current; use available dependency, secret, and container scanning. Follow applicable privacy, retention, and data-handling requirements.
- Test important business rules, API validation/contracts, data and messaging boundaries, user-visible behavior, and relevant failure paths. Keep tests deterministic and run relevant checks before review.
- Use coverage as a guide, not as the sole measure of test quality. Mock dependencies for isolated tests while retaining integration tests for behavior mocks cannot validate.
- Keep CI reproducible and aligned with local development. Automate formatting/linting, relevant tests, type checks, security checks, builds, and infrastructure validation as applicable.
- Keep pull requests focused, explain intent and impact, request relevant review, and update tests and documentation when behavior, interfaces, configuration, or operations change.
- AI-generated code must be reviewed for correctness, security, and maintainability. Do not invent contracts, configuration, or infrastructure, and call out assumptions and changes that need human review.

## Applying the Skill

1. Identify the requested change and the relevant standards; do not apply unrelated sections mechanically.
2. Inspect the active project's instructions and established conventions before proposing or editing files.
3. Implement the smallest suitable change, adding or updating focused tests and documentation where needed.
4. Run the smallest relevant project checks and report what changed, what was verified, and any applicable deviations or unresolved risks.
