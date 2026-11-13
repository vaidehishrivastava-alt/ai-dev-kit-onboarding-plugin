export type SensorRow = { pattern: string; command: string; cwd: string };

export const SENSOR_START = "<!-- sensor-dispatch-table:start -->";
export const SENSOR_END = "<!-- sensor-dispatch-table:end -->";

export function parseSensorRows(content: string): SensorRow[] {
  const start = content.indexOf(SENSOR_START);
  const end = content.indexOf(SENSOR_END);
  if (start === -1 || end === -1 || end < start) {
    throw new Error("global.instructions.md is missing the sensor table anchors; refusing to edit it.");
  }

  const lines = content.slice(start + SENSOR_START.length, end).trim().split(/\r?\n/);
  return lines
    .filter((line) => line.trim().startsWith("|"))
    .slice(2)
    .map((line) => {
      const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
      return { pattern: cells[0] ?? "", command: cells[1] ?? "", cwd: cells[2] ?? "" };
    })
    .filter((row) => row.pattern);
}

export function replaceSensorRows(content: string, rows: SensorRow[]): string {
  const start = content.indexOf(SENSOR_START);
  const end = content.indexOf(SENSOR_END);
  if (start === -1 || end === -1 || end < start) {
    throw new Error("global.instructions.md is missing the sensor table anchors; refusing to edit it.");
  }
  for (const [index, row] of rows.entries()) {
    if (!row.pattern.trim() || !row.command.trim() || !row.cwd.trim()) {
      throw new Error(`Complete the file pattern, sensor command, and cwd in row ${index + 1}.`);
    }
    if (/[|\r\n]/.test(row.pattern + row.command + row.cwd)) {
      throw new Error(`Remove pipes and newlines from sensor table row ${index + 1}.`);
    }
  }

  const table = [
    "| File Pattern | Sensor Command | Cwd |",
    "|---|---|---|",
    ...rows.map((row) => `| ${row.pattern.trim()} | ${row.command.trim()} | ${row.cwd.trim()} |`),
  ].join("\n");
  return `${content.slice(0, start + SENSOR_START.length)}\n${table}\n${content.slice(end)}`;
}
