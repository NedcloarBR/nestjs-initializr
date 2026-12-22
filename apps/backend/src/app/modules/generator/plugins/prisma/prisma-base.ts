import { Logger } from "@nestjs/common";
import type { ModuleOption } from "../../../../common/index.js";
import { resolveDevPackage } from "../../../../constants/packages/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import type { DatabaseAction } from "../../core/database-scripts.js";
import { APP_DOCKER_DIR, APP_DOCKERIGNORE } from "../../core/docker-contributions.js";

import { SQL_DATABASES, type SqlDatabase, type SqlDatabaseConfig, sqlDatabases } from "../database/databases.js";
import { storedTables, type TableSet } from "../database/project-tables.js";
import { databaseConfigNamespace } from "./templates/config-integration.templates.js";
import { PrismaBaseTemplates, prismaMigrations } from "./templates/index.js";

/** Prisma has no command to undo a migration: a new one reverts the change */
const PRISMA_SCRIPTS: [DatabaseAction, string][] = [
	["migrate", "prisma migrate deploy"],
	["migration:generate", "prisma migrate dev --create-only"],
	["push", "prisma db push"],
	["studio", "prisma studio"]
];

/** Options shared by the Prisma plugins */
export const PRISMA_OPTIONS = {
	database: {
		values: SQL_DATABASES,
		default: "postgres",
		requires: Object.fromEntries(Object.entries(sqlDatabases).map(([name, { requires }]) => [name, requires]))
	}
} satisfies Record<string, ModuleOption>;

/** What other plugins need to know about the database of the project */
export interface PrismaState {
	module: "nestjs-prisma" | "prisma-standalone";
	database: SqlDatabase;
}

export const PRISMA_STATE = "prisma";

export abstract class PrismaBasePlugin extends BasePlugin {
	public logger = new Logger(PrismaBasePlugin.name);

	protected onGenerate(): void {
		this.setState<PrismaState>(PRISMA_STATE, { module: this.moduleName, database: this.prismaType });
		this.addPkg("@prisma/client");
		// The container migrates the database on startup, so it keeps the CLI
		this.addDependencies([{ ...resolveDevPackage("prisma", this.packageTarget), dev: !this.migratesOnStartup }]);
		this.addPkg("dotenv");

		const { packages, devPackages } = sqlDatabases[this.prismaType];
		for (const name of packages) this.addPkg(name);
		for (const name of devPackages) this.addDevPkg(name);
		this.generateBaseTemplates();
		this.generateTemplates();

		this.setConstants({
			import: "PrismaModule",
			from: "src/database/prisma/prisma.module"
		});
	}

	protected abstract generateTemplates(): void;

	protected abstract readonly moduleName: PrismaState["module"];

	protected get prismaType(): SqlDatabase {
		return this.getOption<SqlDatabase>("database");
	}

	private get tables(): TableSet[] {
		return storedTables(this.ctx, this.moduleName);
	}

	/** With a server, only when there is a migration to run: without one, the CLI would be there for nothing */
	private get migratesOnStartup(): boolean {
		return this.withDocker && (sqlDatabases[this.prismaType].dataFolder !== undefined || this.tables.length > 0);
	}

	private generateBaseTemplates(): void {
		const database = sqlDatabases[this.prismaType];
		const templates = PrismaBaseTemplates(database, this.moduleFormat);
		this.createFile(templates.prismaConfig.name, templates.prismaConfig.path, templates.prismaConfig.content);

		this.createFile(templates.prismaSchema.name, templates.prismaSchema.path, templates.prismaSchema.content);

		this.addScript("postinstall", "prisma generate");
		for (const [action, command] of PRISMA_SCRIPTS) this.addDatabaseScript({ orm: "prisma", action, command });
		if (this.tables.length > 0) {
			const migrations = prismaMigrations(this.prismaType, this.tables);
			for (const file of migrations) this.createFile(file.name, file.path, file.content);
		}

		this.appendEnv(database.env);

		for (const file of database.docker?.files ?? []) this.createFile(file.name, file.path, file.content);

		const { dataFolder } = database;
		if (dataFolder) {
			this.once(`data-folder:${dataFolder}`, () => {
				this.createFile(".gitkeep", dataFolder, "");
				this.appendToFile("", ".gitignore", `\n# Database\n/${dataFolder}/*\n!/${dataFolder}/.gitkeep`);
				this.appendToFile(APP_DOCKER_DIR, APP_DOCKERIGNORE, `${dataFolder}/*\n!${dataFolder}/.gitkeep`);
			});
		}
		this.addContainers(database);
		// Generated again by the install in the image, from the schema; a stale copy would replace it
		this.appendToFile(APP_DOCKER_DIR, APP_DOCKERIGNORE, "src/__generated__");

		if (this.withConfig) this.addConfigNamespace(databaseConfigNamespace);
	}

	private addContainers({ docker, dataFolder }: SqlDatabaseConfig): void {
		const schemaFiles = ["prisma.config.ts", "prisma"];
		this.addDocker({
			// prisma.config.ts refuses to load without a URL, which generating the client does not use.
			// The import extensions of the client follow tsconfig.json, so ESM projects need it too
			installFiles: [...schemaFiles, "tsconfig.json"],
			installEnvironment: "DATABASE_URL=unused",
			environment: docker && [`DATABASE_URL=${docker.url}`],
			service: docker?.service,
			// The file lives in the volume, out of reach of a migration run on the host
			...(dataFolder && { dataFolders: [dataFolder] }),
			...(this.migratesOnStartup && {
				runtimeFiles: schemaFiles,
				runtimePackages: ["openssl"],
				runtimeEnvironment: ["CHECKPOINT_DISABLE=1"],
				command: "node_modules/.bin/prisma migrate deploy"
			})
		});
	}
}
