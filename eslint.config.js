import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";

const layer = (...groups) => [
  { group: groups, message: "Layer rule: see CLAUDE.md (domain <- state/puzzles <- ui/feedback <- main)." },
];

export default tseslint.config(
  {
    ignores: [
      "dist/**",
      "node_modules/**",
      "worker/node_modules/**",
      ".wrangler/**",
      "pages-dist/**",
      "src/data/**",
      "worker/src/share/glyphs.ts",
      "data/**",
      "test/golden/golden.json",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      "max-lines": ["error", { max: 400, skipBlankLines: true, skipComments: true }],
      "max-params": ["warn", 4],
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-restricted-syntax": [
        "error",
        { selector: "ExportDefaultDeclaration", message: "Use named exports only (CLAUDE.md)." },
      ],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-expressions": ["error", { allowShortCircuit: true, allowTernary: true }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", caughtErrors: "none" }],
    },
  },
  // Soft target: 300 lines per file (the hard limit above is 400).
  { files: ["src/**"], rules: { "max-lines": ["warn", { max: 300, skipBlankLines: true, skipComments: true }] } },
  // Layer rules.
  {
    files: ["src/domain/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: layer("**/ui/*", "**/state/*", "**/puzzles/*", "**/feedback/*", "**/data/*") },
      ],
    },
  },
  {
    files: ["src/state/**", "src/puzzles/**"],
    rules: { "no-restricted-imports": ["error", { patterns: layer("**/ui/*", "**/feedback/*") }] },
  },
  {
    files: ["src/feedback/**"],
    rules: { "no-restricted-imports": ["error", { patterns: layer("**/ui/*", "**/state/*") }] },
  },
  // Tool configs are default exports by convention; so is an ambient module declaration.
  { files: ["**/*.d.ts"], rules: { "no-restricted-syntax": "off" } },
  {
    files: ["vite.config.ts", "eslint.config.js", "vitest*.js", "worker/src/index.ts"],
    rules: { "no-restricted-syntax": "off" },
  },
);
