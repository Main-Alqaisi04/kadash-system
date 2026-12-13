// Lets node scripts import the app's TypeScript sources (Node strips the types itself):
// adds ".ts" to extensionless relative imports and maps "@/x" to "src/x".
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const SRC = path.resolve(fileURLToPath(import.meta.url), "../../../src");

registerHooks({
  resolve(spec, ctx, next) {
    let target = null;
    if (spec.startsWith("@/")) target = path.join(SRC, spec.slice(2));
    else if ((spec.startsWith("./") || spec.startsWith("../")) && ctx.parentURL?.endsWith(".ts")) {
      target = path.resolve(path.dirname(fileURLToPath(ctx.parentURL)), spec);
    }
    if (target && !path.extname(target)) {
      for (const ext of [".ts", ".tsx", "/index.ts"]) {
        if (existsSync(target + ext)) return next(pathToFileURL(target + ext).href, ctx);
      }
    }
    return next(spec, ctx);
  },
});
