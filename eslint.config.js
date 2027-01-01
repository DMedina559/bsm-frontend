import js from "@eslint/js";
import globals from "globals";
import frontend from "./frontend/eslint.config.js";
const browserGlobals = [
  "window",
  "document",
  "navigator",
  "localStorage",
  "sessionStorage",
];

export default [
  { ignores: ["packages/*/dist/**"] },
  ...frontend.map((config) => ({
    ...config,
    ...(config.files
      ? {
          files: config.files.map((pattern) =>
            /^(src|tests)\//.test(pattern) ? `frontend/${pattern}` : pattern,
          ),
        }
      : {}),
    ...(config.ignores
      ? {
          ignores: config.ignores.map((pattern) =>
            /^(src|tests)\//.test(pattern) ? `frontend/${pattern}` : pattern,
          ),
        }
      : {}),
  })),
  {
    files: ["scripts/**/*.mjs", "packages/*/scripts/**/*.mjs"],
    languageOptions: { globals: globals.node },
    rules: js.configs.recommended.rules,
  },
  {
    files: ["packages/**/*.js"],
    ignores: ["packages/*/dist/**", "packages/react/**"],
    rules: {
      "no-restricted-globals": ["error", ...browserGlobals],
      "no-restricted-properties": [
        "error",
        ...browserGlobals.map((property) => ({
          object: "globalThis",
          property,
          message: "Browser APIs belong in the frontend platform adapter.",
        })),
      ],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            "**/frontend/**",
            "react",
            "react/*",
            "react-dom",
            "react-dom/*",
            "@tanstack/react-query",
            "@tanstack/react-query/*",
          ],
        },
      ],
    },
    languageOptions: { globals: { process: "readonly", Buffer: "readonly" } },
  },
  {
    files: ["packages/react/**/*.js"],
    ignores: ["packages/react/dist/**"],
    rules: {
      "no-restricted-globals": ["error", ...browserGlobals],
      "no-restricted-properties": [
        "error",
        ...browserGlobals.map((property) => ({
          object: "globalThis",
          property,
          message: "Browser APIs belong in the frontend platform adapter.",
        })),
      ],
      "no-restricted-imports": [
        "error",
        {
          patterns: ["**/frontend/**", "react-dom", "react-dom/*"],
        },
      ],
    },
    languageOptions: { globals: { process: "readonly", Buffer: "readonly" } },
  },
];
