export function redactSecrets(content: string, secrets: string[]): string {
  return [...new Set(secrets.filter(Boolean))]
    .sort((left, right) => right.length - left.length)
    .reduce((redacted, secret) => redacted.replaceAll(secret, "[REDACTED]"), content);
}
