import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import {
	NESTWHATS_EXTENSIONS,
	NESTWHATS_PLATFORMS,
	type NestWhatsExtension,
	type NestWhatsPlatform,
	nestwhatsTemplates
} from "./templates/index.js";

/**
 * NestWhats Plugin - WhatsApp bot framework for NestJS
 *
 * This plugin creates:
 * - src/modules/nestwhats/nestwhats.module.ts (NestWhatsWrapperModule)
 * - src/modules/nestwhats/nestwhats.service.ts (event handlers)
 * - config, webhook, command and locale files of the selected extensions
 */
@Plugin({
	name: "nestwhats",
	displayName: "NestWhats",
	description: "WhatsApp bot framework running on whatsapp-web.js, Baileys or both",
	priority: 400,
	// NestWhats is ESM only, and Node.js 21 has no require(esm)
	nodeVersions: ["20", "22", "23", "24"],
	options: {
		platforms: { multiple: true, values: NESTWHATS_PLATFORMS, default: ["whatsapp-web.js"] },
		extensions: { multiple: true, optional: true, values: NESTWHATS_EXTENSIONS, default: [] }
	}
})
export class NestWhatsPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("nestwhats") ?? false;
	}

	protected onGenerate(): void {
		const platforms = this.getOption<NestWhatsPlatform[]>("platforms");
		const extensions = this.getOption<NestWhatsExtension[]>("extensions");
		const { files, packages, env, privateFolders } = nestwhatsTemplates(platforms, extensions);

		for (const file of files) {
			this.createFile(file.name, file.path, file.content);
		}
		if (env.length > 0) this.appendToFile("", ".env", `\n${env.join("\n")}`);

		const ignored = `\n# WhatsApp sessions and NestWhats state\n${privateFolders.join("\n")}`;
		this.appendToFile("", ".gitignore", ignored);
		if (this.ctx.metadata.docker) {
			this.appendToFile("", ".dockerignore", ignored);
			if (extensions.includes("dashboard")) this.setupDashboardContainer();
		}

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

	/** The image has no .env file, so the password comes from the host through docker compose */
	private setupDashboardContainer(): void {
		const port = '      - "4404:4404"';
		this.replaceInFile("", "docker-compose.yml", port, `${port}\n      - "127.0.0.1:4000:4000"`);
		const nodeEnv = "      - NODE_ENV=production";
		this.replaceInFile(
			"",
			"docker-compose.yml",
			nodeEnv,
			`${nodeEnv}\n      - NESTWHATS_DASHBOARD_PASSWORD=\${NESTWHATS_DASHBOARD_PASSWORD}`
		);
	}
}
