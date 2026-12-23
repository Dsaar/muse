import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Agent skills synced by `prisma skills sync` (vendored code, not ours).
    ".agents/**",
    ".claude/**",
    ".cursor/**",
    ".devin/**",
    // Emitted by `prisma contract emit` and `prisma migration plan`; never edited by hand.
    "prisma/contract.d.ts",
    "migrations/**",
  ]),
]);

export default eslintConfig;
