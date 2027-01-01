import {defineConfig} from "tsup";

export default defineConfig({
    entry: ["src/index.ts"],
    format: ["cjs", "esm"],
    // Published package supports Node >= 18 (see "engines" in package.json)
    target: "node18",
    dts: {
        // tsup 8 injects "baseUrl" into the declaration build, which TypeScript 6 flags as deprecated.
        // Silence it for the declaration build only; the project tsconfig stays free of deprecated options.
        compilerOptions: { ignoreDeprecations: "6.0" },
    },
    splitting: false,
    sourcemap: true,
    clean: true,
    minify: true,
});
