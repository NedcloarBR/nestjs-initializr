import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

// SWC (instead of Vite's default transform) emits the decorator metadata Nest DI relies on
// biome-ignore lint/style/noDefaultExport: Vitest loads the config from the default export
export default defineConfig({
	plugins: [swc.vite({ module: { type: "es6" } })],
	test: {
		globals: true,
		environment: "node",
		include: ["test/**/*.spec.ts"],
		root: import.meta.dirname
	}
});
