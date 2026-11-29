import { createRequire } from "node:module";
import path from "node:path";
import { readFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(currentDir, "..");
const distDir = path.join(backendDir, "dist");
const requireFromBackend = createRequire(path.join(backendDir, "package.json"));
let esbuild;
try {
  esbuild = requireFromBackend("esbuild");
} catch {
  const requireFromTsx = createRequire(requireFromBackend.resolve("tsx/package.json"));
  esbuild = requireFromTsx("esbuild");
}

const pkg = JSON.parse(readFileSync(path.join(backendDir, "package.json"), "utf8"));
const allDeclaredDeps = [
  ...Object.keys(pkg.dependencies ?? {}),
  ...Object.keys(pkg.devDependencies ?? {}),
];
const externalDeps = allDeclaredDeps.filter((dep) => !dep.startsWith("@rab/"));

rmSync(distDir, { recursive: true, force: true });

await esbuild.build({
  entryPoints: [path.join(backendDir, "src/vercel.ts"), path.join(backendDir, "src/server.ts")],
  outdir: distDir,
  bundle: true,
  platform: "node",
  target: "node20",
  format: "cjs",
  external: externalDeps,
  footer: {
    js: "if (module.exports && module.exports.default) { module.exports = module.exports.default; }",
  },
});
