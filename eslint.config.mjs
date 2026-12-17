import js from "@eslint/js";
import { importX } from "eslint-plugin-import-x";
import tseslint from "typescript-eslint";

export default tseslint.config(
    {
        ignores: [
            "dist/**",
            "node_modules/**",
            "eslint.config.mjs",
            "tsup.config.ts",
            "jest.config.js",
            "test/utils/jest.setup.js",
            "test/utils/uuid-cjs.cjs",
        ],
    },
    js.configs.recommended,
    ...tseslint.configs.recommendedTypeChecked,
    {
        languageOptions: {
            parserOptions: {
                project: "./tsconfig.json",
                tsconfigRootDir: import.meta.dirname,
            },
        },
        plugins: {
            "import-x": importX,
        },
        rules: {
            "object-curly-spacing": ["error", "always"],
            "object-shorthand": "warn",
            "prefer-const": "error",
            "@typescript-eslint/no-unused-vars": "error",
            "@typescript-eslint/explicit-function-return-type": "off",
            "semi": ["error", "always"],
            "quotes": ["error", "double"],
            "indent": ["error", 4],
            "import-x/order": [
                "error",
                {
                    "newlines-between": "always",
                    "groups": ["builtin", "external", "internal", "parent", "sibling", "index"],
                    "alphabetize": { order: "asc", caseInsensitive: true },
                },
            ],
        },
    },
);
