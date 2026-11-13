import assert from "node:assert/strict";
import test from "node:test";
import { parseSensorRows, replaceSensorRows, SENSOR_END, SENSOR_START } from "./sensors";

const source = `Intro text
${SENSOR_START}
| File Pattern | Sensor Command | Cwd |
|---|---|---|
| codebase/api/**/*.py | pytest -q | codebase/api |
${SENSOR_END}
Keep this surrounding guidance.
`;

test("parses rows inside the sensor anchors", () => {
  assert.deepEqual(parseSensorRows(source), [
    { pattern: "codebase/api/**/*.py", command: "pytest -q", cwd: "codebase/api" },
  ]);
});

test("replaces only the anchored table and preserves surrounding guidance", () => {
  const result = replaceSensorRows(source, [
    { pattern: "src/**/*.ts", command: "npm test", cwd: "." },
  ]);
  assert.match(result, /^Intro text/m);
  assert.match(result, /Keep this surrounding guidance\./);
  assert.match(result, /\| src\/\*\*\/\*\.ts \| npm test \| \. \|/);
});

test("rejects malformed or unsafe table data", () => {
  assert.throws(() => parseSensorRows("no anchors"), /missing the sensor table anchors/);
  assert.throws(() => replaceSensorRows(source, [{ pattern: "src|x", command: "test", cwd: "." }]), /Remove pipes/);
  assert.throws(() => replaceSensorRows(source, [{ pattern: "", command: "test", cwd: "." }]), /Complete/);
});
