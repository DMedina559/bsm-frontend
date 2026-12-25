import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildComponentMarkdownDocs,
  buildComponentRegistryManifest,
  buildPluginPageJsonSchema,
} from "../frontend/src/features/plugins/componentCatalog.js";

const REPO_ROOT = fileURLToPath(new URL("../", import.meta.url));
const DEFAULT_OUT_DIR = path.join(REPO_ROOT, "docs", "plugin-ui");

function normalizeNewlines(text) {
  return text.replace(/\r\n/g, "\n");
}

function sha256(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function buildPluginUiArtifacts() {
  const baseManifest = buildComponentRegistryManifest();
  const fingerprint = sha256(JSON.stringify(baseManifest));
  const manifest = {
    ...baseManifest,
    fingerprint,
  };
  const pageSchema = buildPluginPageJsonSchema();
  const markdownDocs = `${normalizeNewlines(buildComponentMarkdownDocs()).trimEnd()}\n`;

  return {
    "component-registry.json": `${JSON.stringify(manifest, null, 2)}\n`,
    "page-schema.json": `${JSON.stringify(pageSchema, null, 2)}\n`,
    "COMPONENTS.md": markdownDocs,
  };
}

export function runPluginUiDocsGenerator({
  outDir = DEFAULT_OUT_DIR,
  check = false,
} = {}) {
  const artifacts = buildPluginUiArtifacts();
  const entries = Object.entries(artifacts);

  if (check) {
    const drifted = [];
    for (const [filename, expected] of entries) {
      const targetPath = path.join(outDir, filename);
      let current;
      try {
        current = normalizeNewlines(readFileSync(targetPath, "utf8"));
      } catch {
        drifted.push({ filename, reason: "missing" });
        continue;
      }
      if (current !== expected) {
        drifted.push({ filename, reason: "out of date" });
      }
    }
    return {
      ok: drifted.length === 0,
      drifted,
      files: entries.map(([filename]) => path.join(outDir, filename)),
    };
  }

  mkdirSync(outDir, { recursive: true });
  const written = [];
  for (const [filename, content] of entries) {
    const targetPath = path.join(outDir, filename);
    writeFileSync(targetPath, content, "utf8");
    written.push(targetPath);
  }
  return { ok: true, drifted: [], files: written };
}

function parseArgs(argv) {
  let check = false;
  let outDir = DEFAULT_OUT_DIR;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--check") {
      check = true;
    } else if (arg === "--out-dir") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error('Flag "--out-dir" requires a directory path.');
      }
      outDir = path.resolve(next);
      i += 1;
    } else if (arg.startsWith("--out-dir=")) {
      const value = arg.slice("--out-dir=".length);
      if (!value) {
        throw new Error('Flag "--out-dir=" requires a directory path.');
      }
      outDir = path.resolve(value);
    } else {
      throw new Error(
        `Unknown argument "${arg}". Supported: --check, --out-dir <path>.`,
      );
    }
  }
  return { check, outDir };
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`[plugin-ui] ${error.message}\n`);
    process.exitCode = 1;
  }
  if (parsed) {
    const { check, outDir } = parsed;
    const result = runPluginUiDocsGenerator({ outDir, check });
    if (check) {
      if (!result.ok) {
        for (const item of result.drifted) {
          process.stderr.write(
            `[plugin-ui:check] ${item.filename} is ${item.reason}.\n`,
          );
        }
        process.stderr.write(
          'Run "npm run plugin-ui:generate" to regenerate docs/plugin-ui artifacts.\n',
        );
        process.exitCode = 1;
      } else {
        console.log(
          `Plugin UI docs and schemas are up to date (${result.files.length} files checked).`,
        );
      }
    } else {
      console.log(
        `Generated ${result.files.length} plugin UI artifacts in ${path.relative(REPO_ROOT, outDir) || outDir}.`,
      );
    }
  }
}
