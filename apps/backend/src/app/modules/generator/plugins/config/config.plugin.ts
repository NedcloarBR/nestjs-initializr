import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { CONFIG_NAMESPACES_STATE, LOCAL_CONFIG_SOURCE } from "../../core/config-namespaces.js";
import {
	appConfigNamespace,
	configAppModuleUpdates,
	configIndexTemplate,
	configMainTemplate,
	defineConfigTemplate,
	dotenvTemplate
} from "./templates/index.js";

/**
 * Config Plugin - Generates the typed and validated configuration of the project
 *
 * This plugin creates:
 * - src/config/app.config.ts, the first namespace; other plugins add theirs with `addConfigNamespace()`
 * - src/config/index.ts, which registers every namespace
 * - src/config/define-config.ts, when the project does not use the helpers of the toolkit
 * - ConfigModule.forRoot() in app.module.ts and the config-aware main.ts
 * - .env file
 */
@Plugin({
	name: "config",
	displayName: "Config Module",
	description: "Typed configuration namespaces with @nestjs/config, validated at startup",
	priority: 900
})
export class ConfigPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("config") ?? false;
	}

	protected onGenerate(): void {
		this.addConfigNamespace(appConfigNamespace);
		if (this.configSource === LOCAL_CONFIG_SOURCE) {
			this.createFile(defineConfigTemplate.name, defineConfigTemplate.path, defineConfigTemplate.content);
		}

		this.appendToFile(dotenvTemplate.path, dotenvTemplate.name, dotenvTemplate.content);

		const mainTemplate = configMainTemplate(this.mainType);
		this.createFile(mainTemplate.name, mainTemplate.path, mainTemplate.content);

		this.addPkg("@nestjs/config");
		this.addPkg("class-validator");
		this.addPkg("class-transformer");

		const { import: imports, module } = configAppModuleUpdates;
		this.replaceInFile("src", "app.module.ts", imports.replacer, imports.content);
		this.setConstants({ importArray: module, importIn: "src/app.module.ts" });
	}

	/** The index lists the namespaces of every plugin, so it is only written after all of them ran */
	protected onAfterGenerate(): void {
		const namespaces = this.getState<string[]>(CONFIG_NAMESPACES_STATE) ?? [];
		const index = configIndexTemplate(namespaces, this.configSource);
		this.ctx.files.set(`${index.path}/${index.name}`, index);
	}
}
