import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin, NEST_CLI_ASSETS_STATE } from "../../core/base-plugin.js";
import { TOOLKIT_CONFIG_SOURCE } from "../../core/config-namespaces.js";
import {
	appTemplates,
	configFilesTemplates,
	gitignoreTemplate,
	mainTemplate,
	readmeTemplate
} from "./templates/index.js";

/**
 * Core Plugin - Generates the base NestJS project structure
 *
 * This plugin is always active and creates:
 * - src/app.module.ts, app.controller.ts, app.service.ts
 * - src/main.ts (platform-specific: Fastify or Express)
 * - nest-cli.json, tsconfig.json, tsconfig.build.json
 * - README.md
 */
@Plugin({
	name: "core",
	displayName: "Core",
	description: "Base NestJS project structure",
	priority: 1000
})
export class CorePlugin extends BasePlugin {
	shouldActivate(_ctx: GeneratorContext): boolean {
		return true;
	}

	protected onGenerate(): void {
		for (const template of appTemplates) {
			this.createFile(template.name, template.path, template.content);
		}

		const main = mainTemplate(this.mainType);
		this.createFile(main.name, main.path, main.content);

		const configFiles = configFilesTemplates({
			nestVersion: this.nestVersion,
			moduleFormat: this.moduleFormat,
			testRunner: this.testRunner,
			declaration: !(this.withConfig && this.configSource === TOOLKIT_CONFIG_SOURCE)
		});
		for (const template of configFiles) {
			this.createFile(template.name, template.path, template.content);
		}

		this.createFile(".env", "", "");
		this.createFile(gitignoreTemplate.name, gitignoreTemplate.path, gitignoreTemplate.content);

		this.createFile(readmeTemplate.name, readmeTemplate.path, readmeTemplate.content);

		this.addScript("build", "nest build");
		this.addScript("start", "nest start");
		this.addScript("start:dev", "nest start --watch");
		this.addScript("start:debug", "nest start --debug --watch");
		this.addScript("start:prod", this.forNestVersion({ "11": "node dist/main", "12": "node dist/main.js" }));
	}

	protected onAfterGenerate(): void {
		const assets = this.getState<string[]>(NEST_CLI_ASSETS_STATE);
		const nestCli = this.ctx.files.get("/nest-cli.json");
		if (!(assets?.length && nestCli)) return;

		const config = JSON.parse(nestCli.content);
		config.compilerOptions = {
			...config.compilerOptions,
			assets: assets.map((include) => ({ include, watchAssets: true }))
		};
		nestCli.content = JSON.stringify(config, null, 2);
	}
}
