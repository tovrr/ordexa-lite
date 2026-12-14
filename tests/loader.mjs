// Minimal ESM loader for `node --test`: resolves the "@/" alias and
// transpiles .ts/.tsx with the repo's own TypeScript (no extra dependency).
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXTS = [".ts", ".tsx", "/index.ts", "/index.tsx"];

export async function resolve(specifier, context, next) {
  if (specifier.startsWith("@/")) {
    const base = path.join(root, specifier.slice(2));
    for (const e of ["", ...EXTS]) {
      if (existsSync(base + e) && /\.(tsx?)$/.test(base + e)) {
        return { url: pathToFileURL(base + e).href, shortCircuit: true };
      }
    }
  }
  try {
    return await next(specifier, context);
  } catch (err) {
    // Extensionless subpaths of CJS packages (e.g. "next/link").
    if (
      err?.code === "ERR_MODULE_NOT_FOUND" &&
      !specifier.startsWith(".") &&
      !/\.[cm]?[jt]sx?$/.test(specifier)
    ) {
      return next(specifier + ".js", context);
    }
    throw err;
  }
}

export async function load(url, context, next) {
  if (/\.tsx?$/.test(url) && url.startsWith("file:") && !url.includes("/node_modules/")) {
    const src = readFileSync(fileURLToPath(url), "utf8");
    const out = ts.transpileModule(src, {
      fileName: fileURLToPath(url),
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    });
    return { format: "module", source: out.outputText, shortCircuit: true };
  }
  return next(url, context);
}
