import { createHash } from "node:crypto";
import { CODEOWNERS_TEMPLATE } from "./codeownersTemplate";

export type CodeownersRule = {
  pattern: string;
  owners: string;
};

export function parseCodeowners(content: string): CodeownersRule[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"))
    .map((line) => {
      const [pattern = "", ...owners] = line.split(/\s+/);
      return { pattern, owners: owners.join(" ") };
    });
}

export function validateCodeowners(content: string): string | null {
  const lines = content.split(/\r?\n/);
  let hasRule = false;

  for (const [index, rawLine] of lines.entries()) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const [pattern, ...owners] = line.split(/\s+/);
    if (!pattern || owners.length === 0 || owners.some((owner) => !owner.startsWith("@"))) {
      return `Line ${index + 1} must contain a path pattern and GitHub owner(s) beginning with @.`;
    }
    hasRule = true;
  }

  return hasRule ? null : "Add at least one ownership rule before saving.";
}

export function hashContent(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}
