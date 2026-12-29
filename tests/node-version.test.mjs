import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

test("README and CI name the same Node.js major version", () => {
  const readme = read("README.md").match(/Requires Node\.js (\d+)(?:\.\d+)* or newer\./);
  assert.ok(readme, 'README.md has no "Requires Node.js X or newer." sentence');

  const ci = [...read(".github/workflows/ci.yml").matchAll(/^\s*node-version:\s*(.+)$/gm)];
  assert.ok(ci.length > 0, "ci.yml sets no node-version");
  for (const [, value] of ci) {
    const major = value.match(/^["']?v?(\d+)/)?.[1];
    assert.equal(major, readme[1], `ci.yml uses Node.js ${value}, README.md asks for ${readme[1]}`);
  }
});
