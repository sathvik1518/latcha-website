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
    // data copied once from the old owner page (long SVG strings), not hand-written code
    "app/admin.html/legacy-markup.ts",
    "app/admin.html/legacy-icons.ts",
  ]),
]);

export default eslintConfig;
