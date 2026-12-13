import { Logger } from "@nestjs/common";
import type { ModuleOption } from "../../../../common/index.js";
import { resolveDevPackage } from "../../../../constants/packages/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { PRISMA_DATABASES, type PrismaDatabase, type PrismaDatabaseConfig, prismaDatabases } from "./databases.js";
import { databaseConfigNamespace } from "./templates/config-integration.templates.js";
import { PrismaBaseTemplates } from "./templates/index.js";

/** Options shared by the Prisma plugins */
export const PRISMA_OPTIONS = {
	database: {
		values: PRISMA_DATABASES,
		default: "postgres",
		requires: Object.fromEntries(Object.entries(prismaDatabases).map(([name, { requires }]) => [name, requires]))
	}
} satisfies Record<string, ModuleOption>;

export abstract class PrismaBasePlugin extends BasePlugin {
	public logger = new Logger(PrismaBasePlugin.name);

	protected onGenerate(): void {
		this.addPkg("@prisma/client");
		// The container of a database without a server migrates it on startup, so it keeps the CLI
		const migratesOnStartup = this.withDocker && prismaDatabases[this.prismaType].dataFolder !== undefined;
		this.addDependencies([{ ...resolveDevPackage("prisma", this.packageTarget), dev: !migratesOnStartup }]);
		this.addPkg("dotenv");

		const { packages, devPackages } = prismaDatabases[this.prismaType];
		for (const name of packages) this.addPkg(name);
		for (const name of devPackages) this.addDevPkg(name);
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

		for (const file of database.docker?.files ?? []) this.createFile(file.name, file.path, file.content);

		if (database.dataFolder) {
			this.createFile(".gitkeep", database.dataFolder, "");
			this.appendToFile("", ".gitignore", `\n# Database\n/${database.dataFolder}/*\n!/${database.dataFolder}/.gitkeep`);
			this.appendToFile("", ".dockerignore", `${database.dataFolder}/*\n!${database.dataFolder}/.gitkeep`);
		}
		this.addContainers(database);
		// Generated again by the install in the image, from the schema; a stale copy would replace it
		this.appendToFile("", ".dockerignore", "src/generated");

		if (this.withConfig) this.addConfigNamespace(databaseConfigNamespace);
	}

	private addContainers({ docker, dataFolder }: PrismaDatabaseConfig): void {
		const schemaFiles = ["prisma.config.ts", "prisma"];
		this.addDocker({
			// prisma.config.ts refuses to load without a URL, which generating the client does not use.
			// The import extensions of the client follow tsconfig.json, so ESM projects need it too
			installFiles: [...schemaFiles, "tsconfig.json"],
			installEnvironment: "DATABASE_URL=unused",
			environment: docker && [`DATABASE_URL=${docker.url}`],
			service: docker?.service,
			// The file lives in the volume, out of reach of a migration run on the host
			...(dataFolder && {
				dataFolders: [dataFolder],
				runtimeFiles: schemaFiles,
				runtimePackages: ["openssl"],
				runtimeEnvironment: ["CHECKPOINT_DISABLE=1"],
				command: "node_modules/.bin/prisma migrate deploy"
			})
		});
	}
}
