import tseslint from "typescript-eslint";
export default tseslint.config({ ignores: ["dist", "art/cache", "art/out", "node_modules"] }, ...tseslint.configs.recommended, {
  rules: { "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" }], "@typescript-eslint/no-unused-expressions": "off", "@typescript-eslint/no-explicit-any": "off" },
});
