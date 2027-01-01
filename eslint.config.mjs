// @ts-check
import eslint from "@eslint/js";
import stylistic from "@stylistic/eslint-plugin";
import { createNodeResolver, importX } from "eslint-plugin-import-x";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
    // Replaces the old .eslintignore and .eslintrc.json "ignorePatterns"
    globalIgnores([
        "dist/**",
        "node_modules/**",
        "coverage/**",
        "tsup.config.ts",
        "jest.config.js",
        "eslint.config.mjs",
        "test/utils/jest.setup.js",
        "test/utils/jest.afterEnv.js",
    ]),
    eslint.configs.recommended,
    tseslint.configs.recommended,
    tseslint.configs.recommendedTypeChecked,
    {
        languageOptions: {
            parserOptions: {
                project: "./tsconfig.json",
                tsconfigRootDir: import.meta.dirname,
            },
        },
        plugins: {
            "@stylistic": stylistic,
            "import-x": importX,
        },
        settings: {
            "import-x/resolver-next": [createNodeResolver()],
        },
        rules: {
            // Replaces the deprecated "@stylistic/object-curly-spacing": ["error", "always"].
            // Only brace lists are checked; (), [] and <> stay unchecked as before.
            "@stylistic/list-style": ["error", {
                singleLine: { spacing: "always" },
                overrides: { "()": "off", "[]": "off", "<>": "off" },
            }],
            "object-shorthand": "warn",
            "prefer-const": "error",
            "@typescript-eslint/no-unused-vars": "error",
            "@typescript-eslint/explicit-function-return-type": "off",
            "@stylistic/semi": ["error", "always"],
            "@stylistic/quotes": ["error", "double"],
            "@stylistic/indent": ["error", 4],
            "import-x/order": [
                "error",
                {
                    "newlines-between": "always",
                    groups: [
                        "builtin",
                        "external",
                        "internal",
                        "parent",
                        "sibling",
                        "index",
                    ],
                    alphabetize: {
                        order: "asc",
                        caseInsensitive: true,
                    },
                },
            ],
        },
    },
);
