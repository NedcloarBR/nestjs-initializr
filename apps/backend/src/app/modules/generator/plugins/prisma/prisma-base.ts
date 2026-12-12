import { Logger } from "@nestjs/common";
import type { DEV_NPM_PACKAGE_KEYS, NPM_PACKAGE_KEYS } from "../../../../../types/index.js";
import type { ModuleOption } from "../../../../common/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { prismaConfigIntegrationTemplates } from "./templates/config-integration.templates.js";
import { PrismaBaseTemplates } from "./templates/index.js";

export const PRISMA_DATABASES = ["postgres"] as const;
export type PrismaDatabase = (typeof PRISMA_DATABASES)[number];

/** Options shared by the Prisma plugins */
export const PRISMA_OPTIONS = {
	database: { values: PRISMA_DATABASES, default: "postgres" }
} satisfies Record<string, ModuleOption>;

export abstract class PrismaBasePlugin extends BasePlugin {
	public logger = new Logger(PrismaBasePlugin.name);

	protected onGenerate(): void {
		this.addPkg("@prisma/client");
		this.addDevPkg("prisma");
		this.addPkg("dotenv");

		for (const pkg of this.getDatabasePackage(this.prismaType)) {
			pkg.dev ? this.addDevPkg(pkg.name as DEV_NPM_PACKAGE_KEYS) : this.addPkg(pkg.name as NPM_PACKAGE_KEYS);
		}
		this.addRootFolder("prisma");
		this.generateBaseTemplates();
		this.generateTemplates();

		this.setConstants({
			import: "PrismaModule",
			export: 'export { PrismaModule } from "./database/prisma/prisma.module";',
			importArray: "PrismaModule",
			importIn: "src/app.module.ts"
		});
	}

	protected abstract generateTemplates(): void;

	protected get prismaType(): PrismaDatabase {
		return this.getOption<PrismaDatabase>("database");
	}

	private generateBaseTemplates(): void {
		const templates = PrismaBaseTemplates(this.prismaType, this.moduleFormat);
		this.createFile(templates.prismaConfig.name, templates.prismaConfig.path, templates.prismaConfig.content);

		this.createFile(templates.prismaSchema.name, templates.prismaSchema.path, templates.prismaSchema.content);

		this.addScript("postinstall", "prisma generate");

		this.ctx.metadata.modules?.includes("config")
			? this.appendToFile("", ".env", `\n${templates.dotenv.content}`)
			: this.createFile(".env", "", templates.dotenv.content);

		this.replaceInFile(
			"",
			"docker-compose.yml",
			templates.dockerCompose.dependsOn.replacer,
			templates.dockerCompose.dependsOn.content
		);

		this.appendToFile("", "docker-compose.yml", templates.dockerCompose.service.content);

		if (this.withConfig) {
			this.setupConfigIntegration();
		}
	}

	private setupConfigIntegration(): void {
		const templates = prismaConfigIntegrationTemplates;
		this.createFile(templates.prismaEnvConfig.name, templates.prismaEnvConfig.path, templates.prismaEnvConfig.content);

		this.replaceInFile("src/types", "index.d.ts", templates.indexDTs.replacer, templates.indexDTs.content);

		this.replaceInFile(
			"src/modules/config",
			"config.module.ts",
			templates.configModuleImport.replacer,
			templates.configModuleImport.content
		);
		this.replaceInFile(
			"src/modules/config",
			"config.module.ts",
			templates.configModuleLoad.replacer,
			templates.configModuleLoad.content
		);

		this.replaceInFile(
			"src/modules/config",
			"config.service.ts",
			templates.configServiceImport.replacer,
			templates.configServiceImport.content
		);
		this.replaceInFile(
			"src/modules/config",
			"config.service.ts",
			templates.configServiceType.replacer,
			templates.configServiceType.content
		);
	}

	private getDatabasePackage(type: string) {
		const databasePackages: Record<string, { name: NPM_PACKAGE_KEYS | DEV_NPM_PACKAGE_KEYS; dev: boolean }[]> = {
			postgres: [
				{ name: "pg", dev: false },
				{ name: "@types/pg", dev: true },
				{ name: "@prisma/adapter-pg", dev: false }
			]
		};

		return databasePackages[type] || [];
	}
}
