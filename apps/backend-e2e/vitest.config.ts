import { defineConfig } from "vitest/config";

// biome-ignore lint/style/noDefaultExport: Vitest loads the config from the default export
export default defineConfig({
	test: {
		root: import.meta.dirname,
		environment: "node",
		globals: true,
		include: ["src/**/*.spec.ts", "src/**/*.test.ts"],
		globalSetup: ["src/support/global-setup.ts"],
		setupFiles: ["src/support/test-setup.ts"],
		passWithNoTests: true
	}
});
