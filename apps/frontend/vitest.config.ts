import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// biome-ignore lint/style/noDefaultExport: Vitest loads the config from the default export
export default defineConfig({
	plugins: [react()],
	resolve: {
		alias: { "@": path.resolve(import.meta.dirname, "src") }
	},
	test: {
		root: import.meta.dirname,
		environment: "jsdom",
		globals: true,
		include: ["src/**/*.{spec,test}.{ts,tsx}"],
		passWithNoTests: true
	}
});
