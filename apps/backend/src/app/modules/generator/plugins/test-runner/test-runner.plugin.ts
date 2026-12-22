import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { JestConfigTemplate, jestScripts, testFiles, vitestScripts, vitestTemplate } from "./templates/index.js";

/**
 * Test Runner Plugin - Jest or Vitest configuration
 *
 * This plugin:
 * - Adds test dependencies (jest/vitest + common testing packages)
 * - Creates config file (jest.config.ts or vitest.config.ts)
 * - Adds test scripts to package.json
 * - Writes a unit test of the AppController and an e2e test of the whole app
 */
@Plugin({
	name: "test-runner",
	displayName: "Test Runner",
	description: "Configures Jest or Vitest with scripts and dependencies",
	priority: 50
})
export class TestRunnerPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return !!ctx.metadata.testRunner;
	}

	protected onGenerate(): void {
		this.addDevPkg("@nestjs/testing");
		this.addDevPkg("supertest");
		this.addDevPkg("@types/supertest");

		if (this.testRunner === "jest") {
			this.generateJest();
		}

		if (this.testRunner === "vitest") {
			this.generateVitest();
		}

		if (this.testRunner) {
			for (const file of testFiles(this.testRunner, this.mainType)) this.createFile(file.name, file.path, file.content);
		}
	}

	private generateJest(): void {
		this.addDevPkg("jest");
		this.addDevPkg("@types/jest");
		this.addDevPkg("ts-jest");
		this.addDevPkg("@jest/globals");

		this.createFile("jest.config.ts", "", JestConfigTemplate);

		for (const script of jestScripts()) {
			this.addScript(script.name, script.command);
		}
	}

	/**
	 * Jest scripts load `--env-file=.env.test`; it is created from the final .env,
	 * which other plugins only finish writing through file updates.
	 */
	protected onAfterGenerate(): void {
		if (this.testRunner !== "jest") return;

		const env = this.ctx.files.get("/.env");
		this.ctx.files.set("/.env.test", { name: ".env.test", path: "", content: env?.content ?? "" });
	}

	private generateVitest(): void {
		const { config, packages } = vitestTemplate;
		for (const pkg of packages) {
			this.addDevPkg(pkg);
		}

		this.createFile("vitest.config.ts", "", config);

		for (const script of vitestScripts) {
			this.addScript(script.name, script.command);
		}
	}
}
