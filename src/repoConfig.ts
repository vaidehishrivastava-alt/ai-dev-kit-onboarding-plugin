export type RepoEntry = { name: string; tier: "core" | "worker" };
export type ReposConfig = {
  github: { org: string; protocol: "ssh" | "https" };
  repos: RepoEntry[];
};

export function validateReposConfig(value: unknown): ReposConfig {
  if (!value || typeof value !== "object") throw new Error("Repository configuration is required.");
  const candidate = value as Partial<ReposConfig>;
  const org = candidate.github?.org?.trim() ?? "";
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(org)) {
    throw new Error("Enter a valid GitHub organization or username.");
  }
  if (candidate.github?.protocol !== "ssh" && candidate.github?.protocol !== "https") {
    throw new Error("Choose SSH or HTTPS as the clone protocol.");
  }
  if (!Array.isArray(candidate.repos)) throw new Error("Select at least one repository.");

  const names = new Set<string>();
  const repos = candidate.repos.map((repo) => {
    if (
      !repo ||
      typeof repo.name !== "string" ||
      !/^[A-Za-z0-9._-]+$/.test(repo.name) ||
      repo.name === "." ||
      repo.name === ".." ||
      (repo.tier !== "core" && repo.tier !== "worker")
    ) {
      throw new Error("Repository names and tiers must be valid.");
    }
    if (names.has(repo.name)) throw new Error(`Repository "${repo.name}" is selected more than once.`);
    names.add(repo.name);
    return { name: repo.name, tier: repo.tier };
  });
  if (repos.length === 0) throw new Error("Select at least one repository.");
  return {
    github: { org, protocol: candidate.github.protocol },
    repos,
  };
}
