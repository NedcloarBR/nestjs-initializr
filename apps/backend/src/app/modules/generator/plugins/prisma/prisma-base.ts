import { Logger } from "@nestjs/common";
import type { ModuleOption } from "../../../../common/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { PRISMA_DATABASES, type PrismaDatabase, prismaDatabases } from "./databases.js";
import { prismaConfigIntegrationTemplates } from "./templates/config-integration.templates.js";
import { PrismaBaseTemplates } from "./templates/index.js";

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

		const { packages, devPackages } = prismaDatabases[this.prismaType];
		for (const name of packages) this.addPkg(name);
		for (const name of devPackages) this.addDevPkg(name);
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
		const database = prismaDatabases[this.prismaType];
		const templates = PrismaBaseTemplates(database, this.moduleFormat);
		this.createFile(templates.prismaConfig.name, templates.prismaConfig.path, templates.prismaConfig.content);

		this.createFile(templates.prismaSchema.name, templates.prismaSchema.path, templates.prismaSchema.content);

		this.addScript("postinstall", "prisma generate");

		this.ctx.metadata.modules?.includes("config")
			? this.appendToFile("", ".env", `\n${templates.dotenv.content}`)
			: this.createFile(".env", "", templates.dotenv.content);

		this.addRootFolder("docker");
		for (const file of database.docker.files) this.createFile(file.name, file.path, file.content);

		const { environment, dependsOn, service } = templates.dockerCompose;
		this.replaceInFile("", "docker-compose.yml", environment.replacer, environment.content);
		this.replaceInFile("", "docker-compose.yml", dependsOn.replacer, dependsOn.content);
		this.appendToFile("", "docker-compose.yml", service.content);
		this.replaceInFile("", "Dockerfile", templates.dockerfile.install.replacer, templates.dockerfile.install.content);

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
}
