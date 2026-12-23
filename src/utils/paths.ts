import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname, extname, isAbsolute, relative, resolve } from "node:path";
import type { Config } from "../config/index.js";

/** Normalizes a path from the client and checks it against the allow-list. */
export function checkPath(path: string, config: Config): string {
  if (!isAbsolute(path)) throw new Error(`Path must be absolute: ${path}`);
  const full = resolve(path);
  const inside = (root: string) => {
    const rel = relative(root, full);
    return rel === "" || (rel.split(/[\\/]/)[0] !== ".." && !isAbsolute(rel));
  };
  if (config.allowedPaths.length > 0 && !config.allowedPaths.some(inside)) {
    throw new Error(`Path is outside AFTER_EFFECTS_MCP_ALLOWED_PATHS: ${full}`);
  }
  return full;
}

/** Checks a file that After Effects will read. */
export function inputFile(path: string, config: Config, extensions?: string[]): string {
  const full = checkPath(path, config);
  checkExtension(full, extensions);
  if (!existsSync(full)) throw new Error(`File not found: ${full}`);
  return full;
}

/** Checks a file that After Effects will write, and creates its folder. */
export async function outputFile(path: string, config: Config, options: { extension?: string; overwrite: boolean }): Promise<string> {
  const full = checkPath(path, config);
  checkExtension(full, options.extension ? [options.extension] : undefined);
  if (existsSync(full) && !options.overwrite) throw new Error(`File already exists: ${full}`);
  await mkdir(dirname(full), { recursive: true });
  return full;
}

function checkExtension(path: string, extensions?: string[]): void {
  if (extensions && !extensions.includes(extname(path).toLowerCase())) throw new Error(`Path must end in ${extensions.join(", ")}: ${path}`);
}
