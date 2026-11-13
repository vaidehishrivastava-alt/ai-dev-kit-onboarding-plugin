export type ProfileAnswers = {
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

export const EMPTY_PROFILE: ProfileAnswers = {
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

export function isProfileAnswers(value: unknown): value is ProfileAnswers {
  if (!value || typeof value !== "object") return false;
  const answers = value as Record<string, unknown>;
  return Object.keys(EMPTY_PROFILE).every((key) => typeof answers[key] === "boolean");
}
