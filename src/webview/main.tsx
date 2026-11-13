import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

type Status = { path: string; exists: boolean; ruleCount: number };
type Preview = {
  path: string;
  currentHash: string;
  currentExists: boolean;
  proposedHash: string;
  customized: boolean;
  unifiedDiff: string;
};
type PreCommitValues = { serviceDir: string; workersGlob: string; iacPrefix: string };
type ProfileAnswers = {
  hasWorkers: boolean;
  hasIac: boolean;
  usesJira: boolean;
  buildsFrontend: boolean;
  buildsAiSolutions: boolean;
  buildsDataPipelines: boolean;
  usesDocker: boolean;
  usesKubernetes: boolean;
  usesDatabases: boolean;
};
type RepoRow = { name: string; visibility: string; selected: boolean; tier: "core" | "worker" };
type ReposConfig = { github: { org: string; protocol: "ssh" | "https" }; repos: Array<{ name: string; tier: "core" | "worker" }> };
type SensorRow = { pattern: string; command: string; cwd: string };
type JiraValues = { baseUrl: string; email: string; apiToken: string; boardId: string; projectKey: string };
type JiraPreview = { files: Array<{ relPath: string; exists: boolean; currentHash: string; proposedHash: string; diff: string }> };
type Prerequisite = {
  id: string;
  label: string;
  installHint: string;
  installed: boolean;
  installCommand?: string;
};
type HostResponse = { type: "response"; requestId: string; result?: unknown; error?: string };
type VsCodeApi = { postMessage(message: unknown): void };

declare global {
  interface Window {
    acquireVsCodeApi(): VsCodeApi;
  }
}

const vscode = window.acquireVsCodeApi();
const pending = new Map<string, { resolve(value: unknown): void; reject(error: Error): void }>();
let nextRequestId = 0;

window.addEventListener("message", (event: MessageEvent<HostResponse>) => {
  const response = event.data;
  if (response?.type !== "response") return;
  const request = pending.get(response.requestId);
  if (!request) return;
  pending.delete(response.requestId);
  if (response.error) request.reject(new Error(response.error));
  else request.resolve(response.result);
});

function request<T>(type: string, values: Record<string, unknown> = {}): Promise<T> {
  const requestId = `${Date.now()}-${nextRequestId++}`;
  return new Promise<T>((resolve, reject) => {
    pending.set(requestId, { resolve: (value) => resolve(value as T), reject });
    vscode.postMessage({ type, requestId, ...values });
  });
}

function CodeownersStep() {
  const [content, setContent] = useState("");
  const [status, setStatus] = useState<Status | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const editVersion = useRef(0);

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const data = await request<{ status: Status; content: string }>("getOnboardingData");
      setStatus(data.status);
      setContent(data.content);
      setPreview(null);
      editVersion.current++;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function createPreview() {
    const previewVersion = editVersion.current;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const value = await request<Preview>("previewCodeowners", { content });
      if (previewVersion === editVersion.current) setPreview(value);
    } catch (cause) {
      setPreview(null);
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!preview) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await request<{ backupPath?: string }>("writeCodeowners", {
        content,
        currentHash: preview.currentHash,
        currentExists: preview.currentExists,
        proposedHash: preview.proposedHash,
      });
      setNotice(result.backupPath ? `Saved. Backup: ${result.backupPath}` : "Saved CODEOWNERS.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="card">
        <h2>CODEOWNERS</h2>
        {loading ? (
          <p className="muted">Loading workspace file…</p>
        ) : (
          <>
            <p className="muted">
              {status?.exists
                ? `${status.ruleCount} active rule(s) currently in CODEOWNERS.`
                : "CODEOWNERS does not exist yet. Add at least one rule below."}
            </p>
            <label htmlFor="content">Path pattern followed by GitHub user or team</label>
            <textarea
              id="content"
              spellCheck={false}
              value={content}
              placeholder={"* @your-org/maintainers\n/src/ @your-org/backend"}
              onChange={(event) => {
                setContent(event.target.value);
                setPreview(null);
                setNotice("");
                editVersion.current++;
              }}
            />
            <p className="hint">One rule per line; for example: <code>/src/ @your-org/backend</code></p>
            <div className="actions">
              <button disabled={busy || loading} onClick={() => void createPreview()}>
                {busy ? "Working…" : "Preview changes"}
              </button>
              <button className="secondary" disabled={busy || loading} onClick={() => void refresh()}>
                Reload file
              </button>
            </div>
          </>
        )}
      </section>

      {preview && (
        <section className="card">
          <h2>Review before writing</h2>
          {preview.customized && <p className="warning">The existing file will be backed up before it is replaced.</p>}
          <pre>{preview.unifiedDiff}</pre>
          <button disabled={busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Confirm and write"}
          </button>
        </section>
      )}

      {error && <p className="message error" role="alert">{error}</p>}
      {notice && <p className="message success" role="status">{notice}</p>}
    </>
  );
}

function PreCommitStep() {
  const [values, setValues] = useState<PreCommitValues>({
    serviceDir: "",
    workersGlob: "",
    iacPrefix: "",
  });
  const [exists, setExists] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const editVersion = useRef(0);
  const [installing, setInstalling] = useState(false);

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const data = await request<{ status: { exists: boolean }; values: PreCommitValues }>("getPreCommitData");
      setExists(data.status.exists);
      setValues(data.values);
      setPreview(null);
      editVersion.current++;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  function updateValue(name: keyof PreCommitValues, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
    setPreview(null);
    setNotice("");
    editVersion.current++;
  }

  async function createPreview() {
    const previewVersion = editVersion.current;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const value = await request<Preview>("previewPreCommit", { values });
      if (previewVersion === editVersion.current) setPreview(value);
    } catch (cause) {
      setPreview(null);
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!preview) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await request<{ backupPath?: string }>("writePreCommit", {
        values,
        currentHash: preview.currentHash,
        currentExists: preview.currentExists,
        proposedHash: preview.proposedHash,
      });
      setNotice(result.backupPath
        ? `Saved. Backup: ${result.backupPath}`
        : "Saved .pre-commit-config.yaml.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="card">
        <h2>Configure pre-commit hooks</h2>
        <p className="muted">
          Set the directory names used by the shipped Python, TypeScript, and optional Terraform checks.
        </p>
        {loading ? (
          <p className="muted">Loading current configuration…</p>
        ) : (
          <>
            <div className="substep">
              <h3>Install the Git hook</h3>
              <p className="muted">
                This runs the standard pre-commit install command in a visible integrated terminal.
                If pre-commit is missing, it first installs it with Python pip.
              </p>
              <button disabled={busy || installing} onClick={async () => {
                setInstalling(true);
                setError("");
                try {
                  const result = await request<{ message: string }>("installPreCommit");
                  setNotice(result.message);
                } catch (cause) {
                  setError(cause instanceof Error ? cause.message : String(cause));
                } finally {
                  setInstalling(false);
                }
              }}>
                {installing ? "Opening terminal…" : "Install pre-commit hook"}
              </button>
            </div>
            <p className={exists ? "warning" : "muted"}>
              {exists
                ? "An existing .pre-commit-config.yaml was found. Saving replaces the whole file; review the diff carefully. A backup is made first."
                : "No pre-commit config exists yet. The preview will show the file that gets created."}
            </p>
            <label htmlFor="serviceDir">Core service directory name under codebase/</label>
            <input
              id="serviceDir"
              value={values.serviceDir}
              placeholder="billing-service"
              onChange={(event) => updateValue("serviceDir", event.target.value)}
            />
            <label htmlFor="workersGlob">Workers/lambdas path or glob under codebase/ (optional)</label>
            <input
              id="workersGlob"
              value={values.workersGlob}
              placeholder="Leave blank if you have no workers"
              onChange={(event) => updateValue("workersGlob", event.target.value)}
            />
            <label htmlFor="iacPrefix">IaC directory under codebase/ (optional)</label>
            <input
              id="iacPrefix"
              value={values.iacPrefix}
              placeholder="infra"
              onChange={(event) => updateValue("iacPrefix", event.target.value)}
            />
            <p className="hint">
              Leave the IaC field blank if this workspace has no Terraform repository. These names are
              written into hook file-matching patterns; they do not create or clone directories.
              If you have no worker repositories, leave that field blank to omit worker matches.
            </p>
            <div className="actions">
              <button disabled={busy || loading} onClick={() => void createPreview()}>
                {busy ? "Working…" : "Preview changes"}
              </button>
              <button className="secondary" disabled={busy || loading} onClick={() => void refresh()}>
                Reload file
              </button>
            </div>
          </>
        )}
      </section>

      {preview && (
        <section className="card">
          <h2>Review before writing</h2>
          {preview.customized && (
            <p className="warning">
              This replaces the existing configuration. Confirm that any custom hooks you need are included.
            </p>
          )}
          <pre>{preview.unifiedDiff}</pre>
          <button disabled={busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Confirm and write"}
          </button>
        </section>
      )}

      {error && <p className="message error" role="alert">{error}</p>}
      {notice && <p className="message success" role="status">{notice}</p>}
    </>
  );
}

function PrerequisitesStep() {
  const [tools, setTools] = useState<Prerequisite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [installing, setInstalling] = useState(false);

  async function check() {
    setLoading(true);
    setError("");
    try {
      setTools(await request<Prerequisite[]>("checkPrerequisites"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void check();
  }, []);

  async function install(tool: Prerequisite) {
    setInstalling(true);
    setError("");
    setNotice("");
    try {
      const result = await request<{ message: string }>("installPrerequisite", { toolId: tool.id });
      setNotice(result.message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setInstalling(false);
    }
  }

  const missing = tools.filter((tool) => !tool.installed);

  return (
    <section className="card">
      <h2>Prerequisites check</h2>
      <p className="muted">
        Checks the tools used by the starter kit. Missing tools can be installed with Homebrew on
        macOS after confirmation.
      </p>
      {loading ? (
        <p className="muted">Checking tools available to VS Code…</p>
      ) : (
        <>
          <ul className="tool-list">
            {tools.map((tool) => (
              <li key={tool.id} className={tool.installed ? "tool-ready" : "tool-missing"}>
                <span aria-hidden="true">{tool.installed ? "✓" : "!"}</span>
                <div>
                  <strong>{tool.label}</strong>
                  {!tool.installed && <p className="hint">{tool.installHint}</p>}
                </div>
                <span>{tool.installed ? "Available" : "Missing"}</span>
                {!tool.installed && tool.installCommand && (
                  <button disabled={installing} onClick={() => void install(tool)}>
                    {installing ? "Starting…" : "Install"}
                  </button>
                )}
              </li>
            ))}
          </ul>
          {missing.length === 0 ? (
            <p className="message success" role="status">All checked prerequisites are available.</p>
          ) : (
            <p className="warning">
              {missing.length} prerequisite(s) missing. Install them, then reload VS Code if needed and
              check again.
            </p>
          )}
          <button onClick={() => void check()}>Check again</button>
        </>
      )}
      {error && <p className="message error" role="alert">{error}</p>}
      {notice && <p className="message success" role="status">{notice}</p>}
    </section>
  );
}

const EMPTY_PROFILE: ProfileAnswers = {
  hasWorkers: false,
  hasIac: false,
  usesJira: false,
  buildsFrontend: false,
  buildsAiSolutions: false,
  buildsDataPipelines: false,
  usesDocker: false,
  usesKubernetes: false,
  usesDatabases: false,
};

const PROFILE_QUESTIONS: Array<{ key: keyof ProfileAnswers; group: string; label: string; help?: string }> = [
  { key: "buildsFrontend", group: "Application type", label: "Do you build or maintain frontend applications?", help: "React, Vue, Next.js, etc." },
  { key: "buildsAiSolutions", group: "Application type", label: "Do you build or maintain AI/ML solutions?", help: "LLMs, embeddings, RAG, agents, etc." },
  { key: "buildsDataPipelines", group: "Application type", label: "Do you build or maintain data pipelines?", help: "ETL, data transformation, analytics, etc." },
  { key: "hasWorkers", group: "Infrastructure and DevOps", label: "Do you build or maintain Lambda or worker functions?" },
  { key: "hasIac", group: "Infrastructure and DevOps", label: "Do you manage infrastructure as code?", help: "Terraform, CDK, etc." },
  { key: "usesDocker", group: "Infrastructure and DevOps", label: "Do you use Docker?" },
  { key: "usesKubernetes", group: "Infrastructure and DevOps", label: "Do you deploy to Kubernetes?", help: "EKS, GKE, self-hosted, etc." },
  { key: "usesDatabases", group: "Data and integration", label: "Do you manage databases?", help: "SQL, NoSQL, etc." },
  { key: "usesJira", group: "Process and tools", label: "Do you track tickets in Jira Cloud?" },
];

function ProfileStep({ onJiraChange }: { onJiraChange(value: boolean): void }) {
  const [answers, setAnswers] = useState<ProfileAnswers>(EMPTY_PROFILE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    void request<ProfileAnswers | null>("getProfile").then((saved) => {
      if (saved) {
        setAnswers(saved);
        onJiraChange(saved.usesJira);
      }
    }).catch((cause) => {
      setError(cause instanceof Error ? cause.message : String(cause));
    }).finally(() => setLoading(false));
  }, []);

  async function toggle(key: keyof ProfileAnswers) {
    const next = { ...answers, [key]: !answers[key] };
    setAnswers(next);
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await request("saveProfile", { profile: next });
      if (key === "usesJira") onJiraChange(next.usesJira);
      setNotice("Answers saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  }

  const groups = [...new Set(PROFILE_QUESTIONS.map((question) => question.group))];
  return (
    <section className="card">
      <h2>Tell us about your stack</h2>
      <p className="muted">Your answers are saved in VS Code and are used to show relevant setup steps.</p>
      {loading ? <p className="muted">Loading saved answers…</p> : groups.map((group) => (
        <div key={group} className="question-group">
          <h3>{group}</h3>
          {PROFILE_QUESTIONS.filter((question) => question.group === group).map((question) => (
            <label key={question.key} className="question-row">
              <input
                type="checkbox"
                checked={answers[question.key]}
                disabled={saving}
                onChange={() => void toggle(question.key)}
              />
              <span>
                {question.label}
                {question.help && <small className="hint">{question.help}</small>}
              </span>
            </label>
          ))}
        </div>
      ))}
      {saving && <p className="muted">Saving…</p>}
      {error && <p className="message error" role="alert">{error}</p>}
      {notice && <p className="message success" role="status">{notice}</p>}
    </section>
  );
}

function RepositoriesStep() {
  const [org, setOrg] = useState("");
  const [protocol, setProtocol] = useState<"ssh" | "https">("ssh");
  const [repos, setRepos] = useState<RepoRow[]>([]);
  const [savedConfig, setSavedConfig] = useState<ReposConfig | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cloneOutput, setCloneOutput] = useState<string[]>([]);

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const { config } = await request<{ config: ReposConfig | null }>("getReposData");
      if (config) {
        setOrg(config.github.org);
        setProtocol(config.github.protocol);
        setRepos(config.repos.map((repo) => ({ ...repo, visibility: "configured", selected: true })));
        setSavedConfig(config);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function loadRepos() {
    setBusy(true);
    setError("");
    try {
      const result = await request<Array<{ name: string; visibility: string }>>("listGithubRepos", { org });
      setRepos(result.map((repo) => ({ ...repo, selected: false, tier: "core" })));
      setSavedConfig(null);
      setPreview(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  function configFromSelection(): ReposConfig {
    return {
      github: { org, protocol },
      repos: repos.filter((repo) => repo.selected).map(({ name, tier }) => ({ name, tier })),
    };
  }

  async function createPreview() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setPreview(await request<Preview>("previewRepos", { config: configFromSelection() }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!preview) return;
    const config = configFromSelection();
    setBusy(true);
    setError("");
    try {
      const result = await request<{ backupPath?: string }>("writeRepos", {
        config,
        currentHash: preview.currentHash,
        currentExists: preview.currentExists,
        proposedHash: preview.proposedHash,
      });
      setSavedConfig(config);
      setPreview(null);
      setNotice(result.backupPath ? `Saved. Backup: ${result.backupPath}` : "Saved config/repos.json.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function cloneSelected() {
    if (!savedConfig) return;
    setBusy(true);
    setError("");
    setCloneOutput([]);
    try {
      const output = await request<string[]>("cloneRepos", { config: savedConfig });
      setCloneOutput(output);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2>Configure and clone repositories</h2>
      <p className="muted">Use GitHub CLI to list repositories. Selected repositories are saved before cloning.</p>
      {loading ? <p className="muted">Loading saved repository configuration…</p> : (
        <>
          <label htmlFor="githubOrg">GitHub organization or username</label>
          <div className="actions">
            <input id="githubOrg" value={org} placeholder="your-github-org" onChange={(event) => {
              setOrg(event.target.value);
              setSavedConfig(null);
              setPreview(null);
            }} />
            <button disabled={busy || !org.trim()} onClick={() => void loadRepos()}>Load via gh</button>
          </div>
          <label htmlFor="gitProtocol">Clone protocol</label>
          <select id="gitProtocol" value={protocol} onChange={(event) => {
            setProtocol(event.target.value as "ssh" | "https");
            setSavedConfig(null);
            setPreview(null);
          }}>
            <option value="ssh">SSH</option>
            <option value="https">HTTPS</option>
          </select>
          {repos.length > 0 && (
            <>
              <p>{repos.filter((repo) => repo.selected).length} selected repository/repositories.</p>
              <div className="repo-list">
                {repos.map((repo, index) => (
                  <div className="repo-row" key={repo.name}>
                    <label className="repo-name">
                      <input type="checkbox" checked={repo.selected} onChange={(event) => {
                        const next = [...repos];
                        next[index] = { ...repo, selected: event.target.checked };
                        setRepos(next);
                        setSavedConfig(null);
                        setPreview(null);
                      }} />
                      <span>{repo.name}<small className="hint">{repo.visibility}</small></span>
                    </label>
                    <select aria-label={`Tier for ${repo.name}`} value={repo.tier} disabled={!repo.selected} onChange={(event) => {
                      const next = [...repos];
                      next[index] = { ...repo, tier: event.target.value as "core" | "worker" };
                      setRepos(next);
                      setSavedConfig(null);
                      setPreview(null);
                    }}>
                      <option value="core">Core</option>
                      <option value="worker">Worker</option>
                    </select>
                  </div>
                ))}
              </div>
              <div className="actions">
                <button disabled={busy} onClick={() => void createPreview()}>Preview config</button>
                <button className="secondary" disabled={busy} onClick={() => void refresh()}>Reload config</button>
              </div>
            </>
          )}
        </>
      )}
      {preview && (
        <div className="preview">
          <h3>Review config/repos.json</h3>
          <pre>{preview.unifiedDiff}</pre>
          <button disabled={busy} onClick={() => void save()}>Confirm and save configuration</button>
        </div>
      )}
      {savedConfig && (
        <div className="preview">
          <h3>Clone saved repositories</h3>
          <p className="warning">Cloning uses the selected SSH/HTTPS protocol. Existing directories are skipped.</p>
          <button disabled={busy} onClick={() => void cloneSelected()}>{busy ? "Working…" : "Clone selected repos"}</button>
        </div>
      )}
      {cloneOutput.length > 0 && <pre>{cloneOutput.join("\n")}</pre>}
      {error && <p className="message error" role="alert">{error}</p>}
      {notice && <p className="message success" role="status">{notice}</p>}
    </section>
  );
}

function SensorTableStep() {
  const [rows, setRows] = useState<SensorRow[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const data = await request<{ rows: SensorRow[] }>("getSensorData");
      setRows(data.rows);
      setPreview(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  function updateRow(index: number, patch: Partial<SensorRow>) {
    setRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row));
    setPreview(null);
    setNotice("");
  }

  async function createPreview() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setPreview(await request<Preview>("previewSensors", { rows }));
    } catch (cause) {
      setPreview(null);
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!preview) return;
    setBusy(true);
    setError("");
    try {
      const result = await request<{ backupPath?: string }>("writeSensors", {
        rows,
        currentHash: preview.currentHash,
        currentExists: preview.currentExists,
        proposedHash: preview.proposedHash,
      });
      setNotice(result.backupPath ? `Saved. Backup: ${result.backupPath}` : "Saved Sensor Dispatch Table.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2>Sensor Dispatch Table</h2>
      <p className="muted">Map file patterns to checks agents should run after editing matching files.</p>
      {loading ? <p className="muted">Loading current table…</p> : (
        <>
          {rows.map((row, index) => (
            <div className="sensor-row" key={index}>
              <label>File pattern<input value={row.pattern} placeholder="codebase/service/src/**/*.py" onChange={(event) => updateRow(index, { pattern: event.target.value })} /></label>
              <label>Sensor command<input value={row.command} placeholder="ruff check {file} && pytest -xvs tests/" onChange={(event) => updateRow(index, { command: event.target.value })} /></label>
              <label>Cwd<input value={row.cwd} placeholder="codebase/service/" onChange={(event) => updateRow(index, { cwd: event.target.value })} /></label>
              <button className="secondary" onClick={() => {
                setRows((current) => current.filter((_, rowIndex) => rowIndex !== index));
                setPreview(null);
              }}>Remove row</button>
            </div>
          ))}
          <div className="actions">
            <button className="secondary" onClick={() => setRows((current) => [...current, { pattern: "", command: "", cwd: "" }])}>Add row</button>
            <button disabled={busy} onClick={() => void createPreview()}>Preview changes</button>
          </div>
        </>
      )}
      {preview && (
        <div className="preview">
          <h3>Review before writing</h3>
          <pre>{preview.unifiedDiff}</pre>
          <button disabled={busy} onClick={() => void save()}>Confirm and write</button>
        </div>
      )}
      {error && <p className="message error" role="alert">{error}</p>}
      {notice && <p className="message success" role="status">{notice}</p>}
    </section>
  );
}

function JiraStep() {
  const [values, setValues] = useState<JiraValues>({
    baseUrl: "",
    email: "",
    apiToken: "",
    boardId: "",
    projectKey: "",
  });
  const [configured, setConfigured] = useState(false);
  const [preview, setPreview] = useState<JiraPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const data = await request<{ configured: boolean; values: Omit<JiraValues, "apiToken"> }>("getJiraData");
      setConfigured(data.configured);
      setValues({ ...data.values, apiToken: "" });
      setPreview(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  function update(name: keyof JiraValues, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
    setPreview(null);
    setNotice("");
  }

  async function createPreview() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setPreview(await request<JiraPreview>("previewJira", { values }));
    } catch (cause) {
      setPreview(null);
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!preview) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await request<{ backups: string[]; envBackupSkipped: boolean }>("writeJira", {
        values,
        confirmations: preview.files.map(({ relPath, exists, currentHash, proposedHash }) => ({
          relPath,
          exists,
          currentHash,
          proposedHash,
        })),
      });
      const backupMessage = result.backups.length ? ` Backups: ${result.backups.join(", ")}.` : "";
      const envMessage = result.envBackupSkipped
        ? " The existing .env was not backed up to avoid creating another plaintext copy of the Jira token."
        : "";
      setNotice(`Jira configured.${backupMessage}${envMessage}`);
      setValues((current) => ({ ...current, apiToken: "" }));
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2>Jira integration</h2>
      <p className="muted">
        The API token is masked and redacted in previews. To keep the existing Atlassian Python tools
        working, it is written to the workspace .env file (which should be gitignored) and VS Code
        SecretStorage. Leave the token blank to retain the current .env token.
      </p>
      {loading ? <p className="muted">Loading Jira settings…</p> : (
        <>
          {configured && <p className="message success">A Jira token is already configured.</p>}
          <label htmlFor="jiraUrl">Jira Cloud base URL</label>
          <input id="jiraUrl" value={values.baseUrl} placeholder="https://your-org.atlassian.net" onChange={(event) => update("baseUrl", event.target.value)} />
          <label htmlFor="jiraEmail">Jira account email</label>
          <input id="jiraEmail" value={values.email} placeholder="you@company.com" onChange={(event) => update("email", event.target.value)} />
          <label htmlFor="jiraToken">Atlassian API token</label>
          <input id="jiraToken" type="password" autoComplete="new-password" value={values.apiToken} placeholder={configured ? "Leave blank to keep current token" : "Paste API token"} onChange={(event) => update("apiToken", event.target.value)} />
          <div className="grid-two">
            <label>Jira board ID<input value={values.boardId} placeholder="42" onChange={(event) => update("boardId", event.target.value)} /></label>
            <label>Jira project key<input value={values.projectKey} placeholder="PROJ" onChange={(event) => update("projectKey", event.target.value)} /></label>
          </div>
          <div className="actions">
            <button disabled={busy} onClick={() => void createPreview()}>Preview Jira settings</button>
            <button className="secondary" disabled={busy} onClick={() => void refresh()}>Reload settings</button>
          </div>
        </>
      )}
      {preview && (
        <div className="preview">
          <h3>Review settings (token values are redacted)</h3>
          {preview.files.map((file) => (
            <div key={file.relPath}>
              <h4>{file.relPath}</h4>
              <pre>{file.diff}</pre>
            </div>
          ))}
          <button disabled={busy} onClick={() => void save()}>Confirm and write Jira settings</button>
        </div>
      )}
      {error && <p className="message error" role="alert">{error}</p>}
      {notice && <p className="message success" role="status">{notice}</p>}
    </section>
  );
}

function App() {
  const [activeStep, setActiveStep] = useState<"prerequisites" | "profile" | "repos" | "codeowners" | "pre-commit" | "sensors" | "jira">("prerequisites");
  const [usesJira, setUsesJira] = useState(false);
  const [profileError, setProfileError] = useState("");

  useEffect(() => {
    void request<ProfileAnswers | null>("getProfile").then((profile) => {
      setUsesJira(Boolean(profile?.usesJira));
    }).catch((cause) => {
      setProfileError(cause instanceof Error ? cause.message : String(cause));
    });
  }, []);

  return (
    <main>
      <header>
        <p className="eyebrow">AI DEV KIT · WORKSPACE SETUP</p>
        <h1>Onboarding</h1>
        <p className="muted">Configure files in the workspace selected when you opened this view.</p>
      </header>
      <nav className="step-nav" aria-label="Onboarding steps">
        <button
          className={activeStep === "prerequisites" ? "active" : "secondary"}
          aria-current={activeStep === "prerequisites" ? "step" : undefined}
          onClick={() => setActiveStep("prerequisites")}
        >
          1. Prerequisites
        </button>
        <button
          className={activeStep === "profile" ? "active" : "secondary"}
          aria-current={activeStep === "profile" ? "step" : undefined}
          onClick={() => setActiveStep("profile")}
        >
          2. Stack profile
        </button>
        <button
          className={activeStep === "repos" ? "active" : "secondary"}
          aria-current={activeStep === "repos" ? "step" : undefined}
          onClick={() => setActiveStep("repos")}
        >
          3. Repositories
        </button>
        <button
          className={activeStep === "codeowners" ? "active" : "secondary"}
          aria-current={activeStep === "codeowners" ? "step" : undefined}
          onClick={() => setActiveStep("codeowners")}
        >
          4. CODEOWNERS
        </button>
        <button
          className={activeStep === "pre-commit" ? "active" : "secondary"}
          aria-current={activeStep === "pre-commit" ? "step" : undefined}
          onClick={() => setActiveStep("pre-commit")}
        >
          5. Pre-commit
        </button>
        <button
          className={activeStep === "sensors" ? "active" : "secondary"}
          aria-current={activeStep === "sensors" ? "step" : undefined}
          onClick={() => setActiveStep("sensors")}
        >
          6. Sensors
        </button>
        {usesJira && (
          <button
            className={activeStep === "jira" ? "active" : "secondary"}
            aria-current={activeStep === "jira" ? "step" : undefined}
            onClick={() => setActiveStep("jira")}
          >
            7. Jira
          </button>
        )}
      </nav>
      {profileError && <p className="message error" role="alert">{profileError}</p>}
      {activeStep === "prerequisites" ? (
        <PrerequisitesStep />
      ) : activeStep === "profile" ? (
        <ProfileStep onJiraChange={setUsesJira} />
      ) : activeStep === "repos" ? (
        <RepositoriesStep />
      ) : activeStep === "codeowners" ? (
        <CodeownersStep />
      ) : activeStep === "sensors" ? (
        <SensorTableStep />
      ) : activeStep === "jira" && usesJira ? (
        <JiraStep />
      ) : (
        <PreCommitStep />
      )}
    </main>
  );
}

const style = document.createElement("style");
style.textContent = `
  :root { color-scheme: light dark; font-family: var(--vscode-font-family); color: var(--vscode-foreground); }
  body { margin: 0; padding: 24px; background: var(--vscode-editor-background); }
  main { max-width: 900px; margin: 0 auto; }
  h1 { font-size: 2rem; margin: 0 0 8px; }
  h2 { font-size: 1.15rem; margin: 0 0 8px; }
  .eyebrow, .hint, .muted { color: var(--vscode-descriptionForeground); }
  .eyebrow { font-size: 0.75rem; letter-spacing: 0.08em; }
  .card { border: 1px solid var(--vscode-panel-border); padding: 18px; margin: 20px 0; border-radius: 6px; }
  label { display: block; margin: 16px 0 8px; font-weight: 600; }
  textarea { box-sizing: border-box; width: 100%; min-height: 180px; resize: vertical; padding: 10px; color: var(--vscode-input-foreground); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, transparent); font: var(--vscode-editor-font-size) var(--vscode-editor-font-family); }
  code, pre { font-family: var(--vscode-editor-font-family); }
  pre { white-space: pre-wrap; overflow-wrap: anywhere; padding: 14px; background: var(--vscode-textCodeBlock-background); }
  .actions { display: flex; gap: 8px; margin-top: 16px; }
  button { padding: 7px 12px; color: var(--vscode-button-foreground); background: var(--vscode-button-background); border: 0; cursor: pointer; }
  button:hover { background: var(--vscode-button-hoverBackground); }
  button:disabled { opacity: 0.55; cursor: default; }
  button.secondary { color: var(--vscode-button-secondaryForeground); background: var(--vscode-button-secondaryBackground); }
  .step-nav { display: flex; gap: 8px; margin: 20px 0; flex-wrap: wrap; }
  .step-nav button.active { outline: 1px solid var(--vscode-focusBorder); outline-offset: 2px; }
  .tool-list { list-style: none; padding: 0; }
  .tool-list li { display: grid; grid-template-columns: 24px minmax(0, 1fr) auto auto; align-items: start; gap: 8px; padding: 12px 0; border-bottom: 1px solid var(--vscode-panel-border); }
  .tool-list p { margin: 4px 0 0; }
  .tool-ready { color: var(--vscode-testing-iconPassed); }
  .tool-missing { color: var(--vscode-editorWarning-foreground); }
  .question-group { margin: 20px 0; }
  .question-row { display: flex; align-items: flex-start; gap: 10px; padding: 10px; border-bottom: 1px solid var(--vscode-panel-border); }
  .question-row input, .repo-name input { width: auto; margin-top: 3px; }
  .question-row span, .repo-name span { display: grid; gap: 4px; }
  .actions input { flex: 1; min-width: 0; }
  select { padding: 7px; color: var(--vscode-dropdown-foreground); background: var(--vscode-dropdown-background); border: 1px solid var(--vscode-dropdown-border); }
  .repo-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px; border-bottom: 1px solid var(--vscode-panel-border); }
  .repo-name { display: flex; align-items: flex-start; gap: 8px; margin: 0; }
  .sensor-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) auto; align-items: end; gap: 8px; padding: 10px 0; border-bottom: 1px solid var(--vscode-panel-border); }
  .sensor-row label, .grid-two label { margin: 0; }
  .sensor-row input { margin-top: 5px; }
  .grid-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 14px 0; }
  .grid-two input { margin-top: 5px; }
  .substep { border-bottom: 1px solid var(--vscode-panel-border); padding-bottom: 16px; margin-bottom: 16px; }
  input { box-sizing: border-box; width: 100%; padding: 8px 10px; color: var(--vscode-input-foreground); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, transparent); font: inherit; }
  .warning { color: var(--vscode-editorWarning-foreground); }
  .message { padding: 10px; }
  .error { color: var(--vscode-errorForeground); }
  .success { color: var(--vscode-testing-iconPassed); }
`;
document.head.append(style);

createRoot(document.getElementById("root")!).render(<App />);
