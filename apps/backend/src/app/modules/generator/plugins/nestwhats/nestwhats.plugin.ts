import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { nestwhatsTemplates } from "./templates/index.js";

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
	priority: 400
})
export class NestWhatsPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("nestwhats") ?? false;
	}

	protected onGenerate(): void {
		const { module, service, packages } = this.forNestVersion(nestwhatsTemplates);
		this.createFile(module.name, module.path, module.content);
		this.createFile(service.name, service.path, service.content);

		for (const pkg of packages) {
			this.addPkg(pkg);
		}

		this.setConstants({
			import: "NestWhatsWrapperModule",
			export: 'export { NestWhatsWrapperModule } from "./nestwhats/nestwhats.module";',
			importArray: "NestWhatsWrapperModule",
			importIn: "src/app.module.ts"
		});
	}
}
