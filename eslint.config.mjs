import js from "@eslint/js";
import globals from "globals";

export default [
  js.configs.recommended,
  {
    files: ["frontend/**/*.js"],
    languageOptions: {
      sourceType: "script",
      globals: { ...globals.browser, ...globals.commonjs, KRKit: "readonly", KRCore: "readonly", KRAudio: "readonly", KRInput: "readonly", KRI18n: "readonly", KRState: "readonly", KRView: "readonly", KRSpeech: "readonly" },
    },
  },
  {
    files: ["tests/**/*.mjs", "eslint.config.mjs"],
    languageOptions: { sourceType: "module", globals: { ...globals.node } },
  },
];
