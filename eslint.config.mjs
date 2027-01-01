import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/public/vendor/**", "**/math/generated/**", "**/node_modules/**", "**/dist/**", "**/.expo/**", "**/expo-env.d.ts"] },
  ...tseslint.configs.recommended,
  { rules: { "@typescript-eslint/no-require-imports": "off" } },
);
