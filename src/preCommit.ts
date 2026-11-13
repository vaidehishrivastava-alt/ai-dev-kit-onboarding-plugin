import { PRE_COMMIT_TEMPLATE } from "./preCommitTemplate";

export type PreCommitValues = {
  serviceDir: string;
  workersGlob: string;
  iacPrefix: string;
};

function cleanPlaceholder(value: string | undefined): string {
  return value && !/^<[^>]+>$/.test(value) ? value : "";
}

export function parsePreCommitValues(content: string): PreCommitValues {
  return {
    serviceDir: cleanPlaceholder(/files: \^codebase\/\(([^/]+)\/service\|/.exec(content)?.[1]),
    workersGlob: cleanPlaceholder(/\/service\|([^)]+)\)\//.exec(content)?.[1]),
    iacPrefix: cleanPlaceholder(/id: terraform_fmt\s*\n\s*files: \^codebase\/([^\n]+)/.exec(content)?.[1]),
  };
}

export function buildPreCommitContent(values: PreCommitValues): string {
  const serviceDir = values.serviceDir.trim();
  const workersGlob = values.workersGlob.trim();
  const iacPrefix = values.iacPrefix.trim();

  const serviceError = validateServiceDir(serviceDir);
  if (serviceError) throw new Error(serviceError);
  const workersError = validateWorkersGlob(workersGlob);
  if (workersError) throw new Error(workersError);
  const iacError = validateIacPrefix(iacPrefix);
  if (iacError) throw new Error(iacError);

  let proposed = PRE_COMMIT_TEMPLATE;
  if (workersGlob) {
    proposed = proposed.replaceAll("<lambdas-or-workers>", workersGlob);
  } else {
    proposed = proposed
      .replaceAll("Python linting (service + workers)", "Python linting (service)")
      .replaceAll(
        "files: ^codebase/(<service>/service|<lambdas-or-workers>)/",
        "files: ^codebase/<service>/service/",
      );
  }
  proposed = proposed.replaceAll("<service>", serviceDir);

  if (iacPrefix) {
    proposed = proposed.replaceAll("<iac-repo-prefix>", iacPrefix);
  } else {
    proposed = proposed.replace(/\n  # ── Terraform[\s\S]*?(?=\n  # ── General hygiene)/, "\n");
  }

  return proposed;
}

export function validateServiceDir(value: string): string | null {
  if (!value) return "Enter the core service directory name.";
  if (!/^[A-Za-z0-9._-]+$/.test(value) || value === "." || value === "..") {
    return "Use a single directory name containing only letters, numbers, dots, underscores, or hyphens.";
  }
  return null;
}

export function validateWorkersGlob(value: string): string | null {
  if (!value) return null;
  if (!/^[A-Za-z0-9._/*?+-]+$/.test(value) || value.split("/").includes("..")) {
    return "Use a workspace-relative path/glob with letters, numbers, dots, underscores, slashes, *, ?, +, or hyphens.";
  }
  return null;
}

export function validateIacPrefix(value: string): string | null {
  if (!value) return null;
  if (!/^[A-Za-z0-9._-]+$/.test(value) || value === "." || value === "..") {
    return "Use a single IaC directory name containing only letters, numbers, dots, underscores, or hyphens.";
  }
  return null;
}
