# Organization-Wide Engineering Standards

This document describes the shared engineering principles and sensible defaults for software projects across the organization. It is intended to help teams build software that is consistent, maintainable, secure, and easy to operate without forcing every project into the same architecture or tooling choices.

These standards are a **baseline, not a rigid checklist**. Teams may make reasonable choices based on the project, its constraints, and the technology already in use. Where a project has established conventions, follow them unless there is a clear reason to change.

## How to Read These Categories — **Good to have**
- **Good to have**: Broadly applicable guidance that is useful across most projects, regardless of language, framework, or deployment model. Treat it as the shared organizational baseline.
- **Nice to have**: Guidance that is valuable when a project uses a particular technology, architecture, integration pattern, or maturity level. Adopt it when it applies; do not impose it on unrelated projects.

**Important:** “Nice to have” does not mean unimportant. Security and safe handling of data remain important wherever relevant. The labels are based on how widely a heading applies across the organization's project portfolio, not on the technical importance of the topic.

**Strict classification applied:** Only cross-project practices are marked **Good to have**. Technology-specific or capability-specific sections are marked **Nice to have**, even when the guidance is important for projects that use them.

**Classification summary**

- **Good to have (18):** Scope and Technology Defaults; General Engineering Principles; Repository and Project Organization; Configuration and Secrets; Logging, Monitoring, and Reliability; Security and Privacy; Testing Expectations; Git, Code Review, and Collaboration; Documentation; CI/CD and Delivery; Exceptions and Project-Specific Decisions; Ownership and Maintenance. Python Standards and its subsections; React Standards and its subsections; Serverless Functions: Python.
- **Nice to have (6):**API, Integration, and Data Contracts; GitHub Copilot and AI-Assisted Development; Suggested Adoption Checklist.

---

## Scope and Technology Defaults — **Good to have**
The organization currently uses the following primary technology choices:

- **Python**: Backend services and APIs.
- **React**: Frontend applications and user interfaces.
- **Python**: Serverless functions and event-driven workloads.

Projects may use additional technologies where there is a clear need and the choice is understood by the team. Avoid introducing a new framework, library, or platform just to solve a problem that existing project tools can handle.

## General Engineering Principles — **Good to have**
- Prefer simple, readable solutions over unnecessary abstraction or complexity.
- Keep modules and functions focused on a clear responsibility.
- Reuse existing project patterns when they are appropriate.
- Make changes in small, reviewable steps.
- Design interfaces and contracts so that components can evolve independently.
- Consider reliability, security, performance, and maintainability during design—not only after implementation.
- Avoid premature optimization. Measure or identify a real need before adding complexity.
- Make important assumptions and non-obvious decisions visible in code or documentation.

## Repository and Project Organization — **Good to have**
Use a structure that makes the main application code, tests, configuration, and documentation easy to find. The exact structure may vary by framework and project size.

A typical repository may include:

```text
project-name/
├── src/                  # Application code (where appropriate)
├── tests/                # Automated tests
├── docs/                 # Design and operational documentation
├── scripts/              # Development and maintenance scripts
├── config/               # Non-secret configuration or examples
├── .github/              # Repository guidance and CI workflows, if using GitHub
├── .gitignore
├── README.md
└── pyproject.toml        # Python project configuration, where applicable
```

- Keep production application code separate from tests and one-off scripts.
- Use names that describe the business capability or purpose of a module.
- Avoid creating layers or folders that do not add meaningful separation.
- Do not commit local environments, build output, credentials, or generated files unless the project explicitly requires them.

---

## Python Standards: Backend Services and Serverless Functions — **Good to have**
### General Python Practices — **Good to have**
- Follow [PEP 8](https://peps.python.org/pep-0008/) as the general style reference.
- Use descriptive names and `snake_case` for modules, functions, and variables; use `PascalCase` for classes.
- Prefer clear, straightforward code over clever or overly compressed expressions.
- Add type hints to public interfaces and areas where they improve clarity or tooling support. Expand coverage incrementally in existing codebases.
- Add docstrings or comments where they explain purpose, behavior, constraints, or non-obvious decisions. Avoid comments that merely repeat the code.
- Keep functions reasonably small and focused. Split code when doing so makes responsibilities or tests clearer.
- Use context managers for resources that need reliable cleanup, such as files and connections.
- Handle expected errors explicitly. Avoid broad exception handling that hides failures.
- Apply DRY: avoid duplicating business rules or logic, and extract shared code when it improves clarity. Do not introduce abstractions solely to eliminate small, incidental repetition.
- Prefer simple, focused implementations (KISS) and avoid speculative features or abstractions (YAGNI). Use established design principles such as single responsibility when they make code easier to understand, test, and change.
- Use test-driven development for new behavior and bug fixes where practical: write a failing test that describes the expected behavior, implement the smallest change that makes it pass, then refactor while keeping tests green.

### Backend Services and APIs — **Nice to have**
- Keep request handling, business logic, and persistence concerns reasonably separated.
- Validate and normalize external input at the service boundary.
- Use an established validation and serialization approach already adopted by the project. For new Python APIs, Pydantic is a sensible default.
- For new REST APIs, FastAPI is a preferred option where it fits the team's deployment and operational needs. Existing frameworks do not need to be replaced solely to match this preference.
- Use clear resource-oriented routes and appropriate HTTP methods and status codes.
- Provide consistent error responses without exposing stack traces, secrets, or internal implementation details to clients.
- Document API behavior. Generate or maintain an OpenAPI specification when supported by the framework.
- Set sensible timeouts for outbound network calls and database operations.
- Avoid tightly coupling one service to another service's internal database schema.

### Python Tooling Defaults — **Nice to have**
For new Python projects, the following tools are reasonable defaults. Existing projects may retain equivalent tools already in use.

| Concern | Suggested default | Purpose |
|---|---|---|
| Dependency and project configuration | `pyproject.toml` with the team's chosen package manager | Central project configuration |
| Linting and formatting | Ruff | Consistent style and common code-quality checks |
| Testing | pytest | Unit and integration tests |
| Type checking | mypy or Pyright | Catch type-related issues where useful |
| Pre-commit checks | pre-commit | Run selected checks before commits |
| Coverage reporting | pytest-cov | Understand which code is exercised by tests |

- Pin or constrain dependencies in the manner supported by the project's package manager.
- Prefer actively maintained dependencies with a clear purpose.
- Avoid adding overlapping tools unless there is a demonstrated benefit.
- Keep tool configuration in the repository so that developers and CI use the same settings.

---

## React Standards: Frontend Applications — **Good to have**
### General React Practices — **Good to have**
- Build UI as small, reusable components with clear responsibilities.
- Prefer function components and React hooks for new development.
- Keep components focused; move complex business logic into reusable hooks or separate modules where that improves clarity and testability.
- Use props to make component inputs explicit. Avoid unnecessary global state.
- Choose local, context-based, or application-level state based on the scope and lifetime of the data.
- Avoid duplicating server state in multiple places when a data-fetching or caching approach can manage it.
- Handle loading, empty, error, and success states for user-facing asynchronous operations.
- Use semantic HTML and provide accessible labels, keyboard interaction, and meaningful focus behavior.
- Avoid unnecessary re-renders and memoization. Optimize based on observed performance needs.

### JavaScript and TypeScript — **Good to have**
- Prefer TypeScript for new React applications when the project toolchain supports it.
- In JavaScript projects, use consistent conventions and consider adding types incrementally where useful.
- Avoid `any` in TypeScript when a more specific type can be expressed reasonably.
- Keep shared types and API contracts in a clear, discoverable location.

### Frontend Tooling and Testing — **Nice to have**
- Use the formatter, linter, and test framework already established by the project. For new projects, ESLint and Prettier are common defaults.
- Use the project's existing build tool and package manager rather than introducing alternatives without a reason.
- Test important user flows and component behavior. React Testing Library is a sensible option for component tests.
- Add end-to-end tests for critical workflows when the project's risk and complexity justify them.
- Keep environment-specific frontend configuration separate from source code, and never place secrets in browser-delivered variables.

---

## Serverless Functions: Python — **Good to have**
Serverless functions should be designed for short-lived, independently invoked work, while accounting for the behavior and limits of the chosen cloud platform.

- Keep handlers small. Move reusable business logic into ordinary Python modules that can be tested without invoking the cloud runtime.
- Treat each invocation as independent; do not rely on local process state being retained between invocations.
- Design event handlers to be idempotent where duplicate delivery or retries are possible.
- Validate incoming events and handle malformed or unexpected payloads safely.
- Configure timeouts, memory, concurrency, and retry behavior deliberately rather than relying blindly on platform defaults.
- Use retries only for failures that may succeed on another attempt. Consider dead-letter queues or failure destinations when the platform and workload support them.
- Make external calls with appropriate timeouts and handle throttling and transient failures.
- Keep startup work and package size reasonable to help control initialization time and deployment size.
- Use the platform's supported identity and permission model, granting only the access the function needs.
- Store secrets in an approved secrets-management service; do not put credentials in source code, deployment files, or ordinary environment configuration.
- Log enough context to investigate an invocation, while avoiding sensitive payloads and personal data.
- Test business logic locally and include tests for event parsing, duplicate events, retries, and failure scenarios where relevant.

The exact implementation will depend on the serverless platform and event source. Teams should document platform-specific choices in the service's README or runbook.

---

## API, Integration, and Data Contracts — **Nice to have**
- Define clear request, response, and event schemas for service boundaries.
- Version APIs explicitly, starting at `v1` and introducing a new version such as `v2` for breaking changes. Document version support and deprecation expectations for consumers.
- Follow the OpenAPI specification and maintain an OpenAPI description for APIs wherever practical.
- Prefer backward-compatible changes where consumers may deploy independently.
- Discuss potentially breaking changes with affected consumers before release.
- Validate data received from external systems; do not assume upstream payloads are always complete or correct.
- Use stable identifiers and explicit timestamps and time zones in shared contracts.
- Document important event names, required fields, retry behavior, and ownership.
- For asynchronous integrations, consider duplicate delivery, ordering, retries, and poison messages.

---

## Configuration and Secrets — **Good to have**
- Keep environment-specific settings outside application logic.
- Use environment variables or the configuration mechanism approved by the deployment platform.
- Provide safe example configuration files (for example, `.env.example`) where helpful.
- Do not commit real credentials, access tokens, private keys, or production data.
- Use an approved secrets manager or platform-native secret facility for sensitive values.
- Validate required configuration at application startup and provide actionable error messages without printing secret values.

---

## Logging, Monitoring, and Reliability — **Good to have**
- Use the organization's supported logging and monitoring platform where one exists.
- Prefer structured logs for services that run in managed or distributed environments.
- Include a structured `correlation_id` field in logs to trace a request or operation across components, along with useful context such as service name, environment, and operation.
- Accept and propagate the incoming correlation ID across service boundaries, including downstream requests and asynchronous messages. If one is not provided, generate one at the system boundary; do not replace it with a different ID in each component. Use a consistent transport header (for example, `X-Correlation-ID`) where applicable.
- Do not log passwords, tokens, secrets, or sensitive personal or business data.
- Record errors with enough context to diagnose them, but avoid swallowing exceptions silently.
- Expose health or readiness checks when required by the hosting platform or deployment model.
- Consider metrics and alerts for important service behavior, failures, latency, and resource usage.
- Use timeouts and bounded retries for remote dependencies. Avoid retry loops that can amplify an outage.
- Document operational actions that are not obvious from the code.

---

## Security and Privacy — **Good to have**
- Apply least-privilege access for users, services, functions, and deployment identities.
- Validate and sanitize untrusted input at system boundaries.
- Use approved authentication and authorization mechanisms; do not implement custom cryptography.
- Keep dependencies reasonably current and review security advisories relevant to the project.
- Avoid exposing internal errors, infrastructure details, or sensitive information in API responses and logs.
- Follow applicable organizational privacy, retention, and data-handling requirements.
- Use secure transport for network communication where supported.
- Include dependency, secret, and container scanning in the delivery process where the tooling is available.

---

## Testing Expectations — **Good to have**
Testing should give the team confidence in the behavior and risk profile of a change. The appropriate mix depends on the service and feature.

- Add unit tests for important business rules and non-trivial logic.
- Add integration tests for database, messaging, and external-service boundaries where practical.
- Test API contracts and important request validation behavior.
- For React, test meaningful user interactions and visible outcomes rather than implementation details.
- For serverless functions, test event handling, idempotency, and relevant failure paths.
- Mock external dependencies when a test should be isolated; retain integration tests for behavior that mocks cannot validate.
- Keep tests deterministic and avoid depending on shared mutable environments where possible.
- Run relevant tests locally before requesting review.
- Use coverage reports as a guide to identify gaps, not as the only measure of test quality. Teams may define a coverage target appropriate to their codebase and risk.

---

## Git, Code Review, and Collaboration — **Good to have**
- Use the branching and release workflow adopted by the project.
- Write clear commit messages and pull request descriptions that explain the intent and impact of a change.
- Keep pull requests focused and reasonably sized where possible.
- Include tests and documentation updates when a change affects behavior, interfaces, configuration, or operations.
- Request review from people familiar with the affected area.
- Address review feedback constructively. If a suggestion is not appropriate, explain the reasoning rather than making a change that would reduce correctness or maintainability.
- Do not commit generated files, local settings, or secrets unless explicitly required by the project.

---

## Documentation — **Good to have**
Each service or application should have a README that gives developers enough information to get started and understand how the software is operated.

Depending on the project, include:

- What the service or application does and who owns it.
- Prerequisites and local setup steps.
- How to run, test, lint, and build it.
- Required configuration variables, with example values that contain no secrets.
- API or event-contract documentation.
- Deployment overview and environment details.
- Health checks, dashboards, alerts, and troubleshooting guidance.
- Important design decisions and known limitations.

Keep documentation close to the code it describes and update it when behavior or setup changes.

---

## CI/CD and Delivery — **Good to have**
A project's CI/CD pipeline should provide fast feedback and catch issues before changes are released. The exact pipeline may vary by repository and deployment platform.

For most repositories, consider automating the following checks:

1. Install dependencies using the project's lockfile or approved dependency process.
2. Run formatting and lint checks.
3. Run relevant unit and integration tests.
4. Run type checks where the project uses them.
5. Run dependency or security checks where available.
6. Build the application, package, or container.
7. Validate deployment configuration or infrastructure changes where practical.

- Keep CI steps reproducible and consistent with local development commands.
- Protect production deployments with the approvals and controls required by the organization.
- Prefer repeatable, automated deployments over manual changes to production environments.
- Keep build artifacts and deployment configuration traceable to the source revision.

---

## GitHub Copilot and AI-Assisted Development — **Nice to have**
GitHub Copilot and other AI coding tools may be used to accelerate development, but developers remain responsible for the correctness, security, and maintainability of generated code.

When assisting with a repository, AI tools should:

- Follow this document as the organization-wide baseline and follow the repository's own Copilot instructions for project-specific details.
- Inspect relevant existing code and patterns before proposing or making changes.
- Prefer the libraries, frameworks, and conventions already used by the project.
- Avoid adding dependencies or introducing architectural complexity without a clear reason.
- Include or update tests for meaningful behavior changes.
- Avoid inventing configuration, API contracts, environment variables, or infrastructure resources.
- Never hardcode secrets or use real credentials in examples.
- Explain assumptions and call out changes that require human review, such as database migrations, infrastructure permissions, or breaking API changes.
- Avoid broad refactoring when the task asks for a focused change.

Repository-specific instructions, agent definitions, and skills should live in the repository's agreed Copilot configuration locations. This standards file does not automatically become an active Copilot instruction simply by existing; the repository's Copilot instructions should explicitly reference it when the team wants Copilot to use it.

---

## Exceptions and Project-Specific Decisions — **Good to have**
Not every recommendation is appropriate for every service. A team may use a different framework, tool, folder structure, or testing approach when there is a practical reason.

When deviating from an important shared standard:

- Make the reason clear in the pull request or project documentation.
- Consider the impact on security, reliability, support, and other teams.
- Prefer a documented, intentional decision over an undocumented exception.
- Revisit the decision if the original constraint changes.

Project-specific instructions should add detail to this document, not silently contradict organization-wide security or reliability expectations.

---

## Suggested Adoption Checklist — **Nice to have**
Teams adopting these standards can use the following as a starting point. Not every item needs to be introduced on the first day.

- [ ] Add or update the project README with setup and development commands.
- [ ] Add formatter and linter configuration appropriate to the language.
- [ ] Add automated tests for important behavior.
- [ ] Add pre-commit hooks where they improve the developer workflow.
- [ ] Add CI checks for formatting, linting, tests, and builds.
- [ ] Review configuration and secret-handling practices.
- [ ] Review logging, monitoring, and health-check needs.
- [ ] Document APIs, events, and important integration contracts.
- [ ] Add or update repository-specific Copilot instructions if Copilot is used.
- [ ] Document any meaningful deviations from these defaults.

---

## Ownership and Maintenance — **Good to have**
This document should be maintained by the organization's engineering leadership or an agreed engineering standards group.

Review it periodically and when there are meaningful changes to the organization's supported technology stack, security requirements, or delivery practices. Keep recommendations practical and evolve them based on developer feedback and production experience.
