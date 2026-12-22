import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { APP_DOCKER_DIR, APP_DOCKERIGNORE } from "../../core/docker-contributions.js";
import type { SqlDatabase } from "../database/databases.js";
import { databaseState } from "../database/sql-orm-base.js";
import { PRISMA_STATE, type PrismaState } from "../prisma/index.js";
import {
	BAILEYS_AUTH_STORES,
	type BaileysAuthStore,
	type BaileysSessionDatabase,
	baileysAuthModel,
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
	options: {
		platforms: { multiple: true, values: NESTWHATS_PLATFORMS, default: ["whatsapp-web.js"] },
		extensions: { multiple: true, optional: true, values: NESTWHATS_EXTENSIONS, default: [] },
		/** Where Baileys keeps the sessions; files are fine while developing */
		baileysAuth: {
			values: BAILEYS_AUTH_STORES,
			default: "files",
			requires: {
				prisma: { modules: ["nestjs-prisma", "prisma-standalone"] },
				typeorm: { modules: ["typeorm"] },
				sequelize: { modules: ["sequelize"] },
				mongoose: { modules: ["mongoose"] }
			}
		}
	}
})
export class NestWhatsPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("nestwhats") ?? false;
	}

	protected onGenerate(): void {
		const platforms = this.getOption<NestWhatsPlatform[]>("platforms");
		const extensions = this.getOption<NestWhatsExtension[]>("extensions");
		const session = platforms.includes("baileys") ? this.sessionDatabase() : undefined;
		const { files, packages, env, privateFolders, docker } = nestwhatsTemplates(platforms, extensions, session);
		if (session?.kind === "prisma") {
			const prisma = this.getState<PrismaState>(PRISMA_STATE);
			if (prisma) this.appendToFile("prisma", "schema.prisma", baileysAuthModel(prisma.database));
		}

		for (const file of files) {
			this.createFile(file.name, file.path, file.content);
		}
		if (extensions.includes("locale")) this.useAssets();
		if (env.length > 0) this.appendToFile("", ".env", `\n${env.join("\n")}`);

		const ignored = `\n# WhatsApp sessions and NestWhats state\n${privateFolders.join("\n")}`;
		this.appendToFile("", ".gitignore", ignored);
		if (this.ctx.metadata.docker) {
			this.appendToFile(APP_DOCKER_DIR, APP_DOCKERIGNORE, ignored);
		}

		this.addDocker(docker);

		for (const pkg of packages) {
			this.addPkg(pkg);
		}

		this.setConstants({
			import: "NestWhatsWrapperModule",
			from: "src/modules/nestwhats/nestwhats.module"
		});
	}

	/** The database module Baileys keeps the sessions in, read from the module that set it up */
	private sessionDatabase(): BaileysSessionDatabase | undefined {
		const store = this.getOption<BaileysAuthStore>("baileysAuth");
		switch (store) {
			case "files":
				return undefined;
			case "prisma": {
				const prisma = this.getState<PrismaState>(PRISMA_STATE);
				return prisma && { kind: "prisma", module: prisma.module };
			}
			case "typeorm":
			case "sequelize": {
				const database = this.getState<SqlDatabase>(databaseState(store));
				return database && { kind: store, database };
			}
			case "mongoose":
				return { kind: "mongoose" };
		}
	}
}
