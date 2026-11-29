import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { nestwhatsModuleTemplate, nestwhatsServiceTemplate } from "./templates/index.js";

/**
 * NestWhats Plugin - WhatsApp bot framework for NestJS
 *
 * This plugin creates:
 * - src/modules/nestwhats/nestwhats.module.ts (NestWhatsWrapperModule)
 * - src/modules/nestwhats/nestwhats.service.ts (event handlers)
 */
@Plugin({
	name: "nestwhats",
	displayName: "NestWhats",
	description: "WhatsApp bot framework with whatsapp-web.js integration",
	priority: 400,
	nestVersions: ["11"]
})
export class NestWhatsPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("nestwhats") ?? false;
	}

	protected onGenerate(): void {
		this.createFile(nestwhatsModuleTemplate.name, nestwhatsModuleTemplate.path, nestwhatsModuleTemplate.content);

		this.createFile(nestwhatsServiceTemplate.name, nestwhatsServiceTemplate.path, nestwhatsServiceTemplate.content);

		this.addPkg("nestwhats");
		this.addPkg("whatsapp-web.js");

		this.setConstants({
			token: null,
			import: "NestWhatsWrapperModule",
			export: 'export { NestWhatsWrapperModule } from "./nestwhats/nestwhats.module";',
			importArray: "NestWhatsWrapperModule",
			inject: null,
			importIn: "src/app.module.ts"
		});
	}
}
