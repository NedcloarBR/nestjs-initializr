import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { toolkitStep } from "./templates/index.js";

/**
 * Toolkit Plugin - @nedcloarbr/nestjs-toolkit integration
 *
 * Calls registerHelpers in main.ts before the app is created
 */
@Plugin({
	name: "toolkit",
	displayName: "NestJS Toolkit",
	description: "Integrates @nedcloarbr/nestjs-toolkit with registerHelpers",
	priority: 100
})
export class ToolkitPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("toolkit") ?? false;
	}

	protected onGenerate(): void {
		this.addPkg("@nedcloarbr/nestjs-toolkit");
		this.addBootstrapStep(toolkitStep);
	}
}
