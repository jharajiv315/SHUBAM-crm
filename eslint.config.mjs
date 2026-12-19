import js from "@eslint/js";
import ts from "typescript-eslint";
export default [
  { ignores: ["dist/**", ".data/**", "node_modules/**", "qa/screenshots/**"] },
  {
    files: ["server/**/*.mjs", "qa/**/*.mjs"],
    rules: {
      "no-dupe-keys": "error",
      "no-unreachable": "error",
      "no-constant-condition": "error",
      "no-fallthrough": "error",
      "no-unused-vars": ["error", { argsIgnorePattern: "^_|next" }],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { parser: ts.parser },
    rules: {
      "no-dupe-keys": js.configs.recommended.rules["no-dupe-keys"],
      "no-unreachable": "error",
      "@typescript-eslint/no-unused-vars": ["error", { args: "none" }],
    },
    plugins: { "@typescript-eslint": ts.plugin },
  },
];
