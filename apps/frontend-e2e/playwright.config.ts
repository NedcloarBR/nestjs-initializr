import { workspaceRoot } from "@nx/devkit";
import { nxE2EPreset } from "@nx/playwright/preset";
import { defineConfig, devices } from "@playwright/test";

// For CI, you may want to set BASE_URL to the deployed application.
const baseURL = process.env["BASE_URL"] || "http://localhost:3000";

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
// require('dotenv').config();

/**
 * See https://playwright.dev/docs/test-configuration.
 */

// biome-ignore lint/style/noDefaultExport: <>
export default defineConfig({
	...nxE2EPreset(import.meta.filename, { testDir: "./src" }),
	/* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
	use: {
		baseURL,
		/* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
		trace: "on-first-retry"
	},
	/* Run your local dev server before starting the tests */
	webServer: {
		command: "npx nx build frontend && node apps/frontend/.next/standalone/apps/frontend/server.js",
		url: "http://localhost:3000",
		reuseExistingServer: !process.env.CI,
		cwd: workspaceRoot,
		// The command builds the Next app first; 60s (default) is too tight when other builds run in parallel
		timeout: 180_000
	},
	projects: [
		{
			name: "chromium",
			use: { ...devices["Desktop Chrome"] }
		},

		{
			name: "firefox",
			use: { ...devices["Desktop Firefox"] }
		},

		{
			name: "webkit",
			use: { ...devices["Desktop Safari"] }
		}

		// Uncomment for mobile browsers support
		/* {
      name: 'Mobile Chrome',
      use: { ...devices['Pixel 5'] },
    },
    {
      name: 'Mobile Safari',
      use: { ...devices['iPhone 12'] },
    }, */

		// Uncomment for branded browsers
		/* {
      name: 'Microsoft Edge',
      use: { ...devices['Desktop Edge'], channel: 'msedge' },
    },
    {
      name: 'Google Chrome',
      use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    } */
	]
});
