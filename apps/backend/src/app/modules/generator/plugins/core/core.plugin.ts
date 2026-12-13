import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin, NEST_CLI_ASSETS_STATE, NEST_CLI_PLUGINS_STATE } from "../../core/base-plugin.js";
import {
	BOOTSTRAP_STEPS_STATE,
	type BootstrapStep,
	bootstrapFiles,
	gracefulShutdownStep,
	mainTemplate
} from "../../core/bootstrap-steps.js";
import { TOOLKIT_CONFIG_SOURCE } from "../../core/config-namespaces.js";
import {
	DATABASE_SCRIPTS_STATE,
	type DatabaseScript,
	databaseScripts,
	databaseSection,
	runScriptCommand
} from "../../core/database-scripts.js";
import {
	INSTRUMENTATION_NODE_ARGS,
	INSTRUMENTATIONS_STATE,
	type Instrumentation,
	instrumentationFiles
} from "../../core/instrumentation.js";
import { readmeCommands } from "../../core/readme-commands.js";
import { START_SCRIPTS, startScript } from "../../core/start-scripts.js";
import { USAGE_NOTES_STATE, type UsageNote, usageSection } from "../../core/usage-notes.js";
import { appTemplates, configFilesTemplates, gitignoreTemplate, readmeTemplate } from "./templates/index.js";
import { README_COMMANDS } from "./templates/readme.template.js";

/**
 * Core Plugin - Generates the base NestJS project structure
 *
 * This plugin is always active and creates:
 * - src/app/app.module.ts, app.controller.ts, app.service.ts
 * - src/main.ts and src/bootstrap, from the steps every plugin declared (platform-specific)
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

		const configFiles = configFilesTemplates({
			nestVersion: this.nestVersion,
			moduleFormat: this.moduleFormat,
			testRunner: this.testRunner,
			declaration: !(this.withConfig && this.configSource === TOOLKIT_CONFIG_SOURCE),
			strictNullChecks: this.validator === "arktype"
		});
		for (const template of configFiles) {
			this.createFile(template.name, template.path, template.content);
		}

		this.addBootstrapStep(gracefulShutdownStep(this.mainType));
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
		this.writeMain();
		this.writeInstrumentation();
		this.writeStartScripts();
		this.writeNestCli();
		this.writeReadme();
	}

	/** Database scripts first: the README lists them */
	private writeReadme(): void {
		const run = runScriptCommand(this.packageManager);
		const database = databaseScripts(this.getState<DatabaseScript[]>(DATABASE_SCRIPTS_STATE) ?? [], run);
		for (const { name, command } of database) {
			if (!this.ctx.scripts.some((script) => script.name === name)) this.ctx.scripts.push({ name, command });
		}

		const readme = this.ctx.files.get("/README.md");
		if (!readme) return;
		const usage = usageSection(this.getState<UsageNote[]>(USAGE_NOTES_STATE) ?? [], {
			// Biome formats the code inside Markdown too
			tabs: this.linterFormatter === "biome"
		});
		const commands = readmeCommands(this.ctx.scripts, {
			install: `${this.packageManager} install`,
			run,
			extra: `${databaseSection(database, run)}${usage}`
		});
		readme.content = readme.content.replace(README_COMMANDS, () => commands);
	}

	/** Written last: every plugin has declared what main.ts runs */
	private writeMain(): void {
		const steps = this.getState<BootstrapStep[]>(BOOTSTRAP_STEPS_STATE) ?? [];
		const main = mainTemplate({ mainType: this.mainType, withConfig: this.withConfig, steps });
		for (const file of [main, ...bootstrapFiles(steps)]) this.ctx.files.set(`${file.path}/${file.name}`, file);
	}

	private writeInstrumentation(): void {
		const files = instrumentationFiles(this.getState<Instrumentation[]>(INSTRUMENTATIONS_STATE) ?? []);
		for (const file of files) this.ctx.files.set(`${file.path}/${file.name}`, file);
	}

	private writeStartScripts(): void {
		const settings = {
			nodeVersion: this.nodeVersion,
			loadEnv: !this.withConfig && Boolean(this.ctx.files.get("/.env")?.content.trim()),
			nodeArguments: this.getState(INSTRUMENTATIONS_STATE) ? INSTRUMENTATION_NODE_ARGS : []
		};
		for (const script of this.ctx.scripts) {
			if (START_SCRIPTS.has(script.name)) script.command = startScript(script.command, settings);
		}
	}

	private writeNestCli(): void {
		const assets = this.getState<string[]>(NEST_CLI_ASSETS_STATE);
		const plugins = this.getState<object[]>(NEST_CLI_PLUGINS_STATE);
		const nestCli = this.ctx.files.get("/nest-cli.json");
		if (!(nestCli && (assets || plugins))) return;

		const config = JSON.parse(nestCli.content);
		config.compilerOptions = {
			...config.compilerOptions,
			...(assets && { assets: assets.map((include) => ({ include, watchAssets: true })) }),
			...(plugins && { plugins })
		};
		nestCli.content = JSON.stringify(config, null, 2);
	}
}
