import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildPluginUiArtifacts,
  runPluginUiDocsGenerator,
} from "../generate-plugin-ui-docs.mjs";
import { COMPONENT_CATALOG } from "../../frontend/src/features/plugins/componentCatalog.js";

const REPO_ROOT = fileURLToPath(new URL("../../", import.meta.url));
const DOCS_DIR = path.join(REPO_ROOT, "docs", "plugin-ui");

test("docs/plugin-ui artifacts are generated and pass drift check", () => {
  const result = runPluginUiDocsGenerator({ outDir: DOCS_DIR, check: true });
  assert.equal(
    result.ok,
    true,
    `Expected docs/plugin-ui to be up to date, drifted: ${JSON.stringify(result.drifted)}`,
  );

  const registry = JSON.parse(
    readFileSync(path.join(DOCS_DIR, "component-registry.json"), "utf8"),
  );
  const pageSchema = JSON.parse(
    readFileSync(path.join(DOCS_DIR, "page-schema.json"), "utf8"),
  );
  const markdown = readFileSync(path.join(DOCS_DIR, "COMPONENTS.md"), "utf8");

  assert.equal(registry.counts.components, COMPONENT_CATALOG.length);
  assert.equal(registry.components.length, COMPONENT_CATALOG.length);
  assert.match(registry.fingerprint, /^[a-f0-9]{64}$/);
  assert.equal(pageSchema.$schema, "http://json-schema.org/draft-07/schema#");

  for (const comp of COMPONENT_CATALOG) {
    assert.ok(
      markdown.includes(`### \`${comp.type}\``),
      `COMPONENTS.md missing heading for ${comp.type}`,
    );
  }
});

test("plugin UI docs generator detects missing and drifted files in --check mode", () => {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), "bsm-plugin-ui-docs-"));
  try {
    const missingCheck = runPluginUiDocsGenerator({
      outDir: tempDir,
      check: true,
    });
    assert.equal(missingCheck.ok, false);
    assert.equal(missingCheck.drifted.length, 3);

    const gen = runPluginUiDocsGenerator({ outDir: tempDir, check: false });
    assert.equal(gen.ok, true);

    const cleanCheck = runPluginUiDocsGenerator({
      outDir: tempDir,
      check: true,
    });
    assert.equal(cleanCheck.ok, true);

    writeFileSync(
      path.join(tempDir, "COMPONENTS.md"),
      "# Drifted content\n",
      "utf8",
    );
    const driftedCheck = runPluginUiDocsGenerator({
      outDir: tempDir,
      check: true,
    });
    assert.equal(driftedCheck.ok, false);
    assert.deepEqual(driftedCheck.drifted, [
      { filename: "COMPONENTS.md", reason: "out of date" },
    ]);

    const artifacts = buildPluginUiArtifacts();
    assert.equal(Object.keys(artifacts).length, 3);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test("plugin UI docs CLI rejects unknown flags", () => {
  const scriptPath = path.join(
    REPO_ROOT,
    "scripts",
    "generate-plugin-ui-docs.mjs",
  );
  assert.throws(
    () =>
      execFileSync(process.execPath, [scriptPath, "--chekc"], {
        stdio: "pipe",
      }),
    (err) =>
      err.status === 1 && String(err.stderr).includes("Unknown argument"),
  );
});
