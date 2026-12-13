import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { CQRS_USAGE } from "./templates/index.js";

/**
 * CQRS Plugin - commands, queries and events with @nestjs/cqrs
 */
@Plugin({
	name: "cqrs",
	displayName: "CQRS",
	description: "Commands, queries and events with @nestjs/cqrs",
	priority: 400
})
export class CqrsPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("cqrs") ?? false;
	}

	protected onGenerate(): void {
		this.addPkg("@nestjs/cqrs");
		this.addUsage(CQRS_USAGE);
		this.setConstants({ import: "CqrsModule", package: "@nestjs/cqrs", importArray: "CqrsModule.forRoot()" });
	}
}
