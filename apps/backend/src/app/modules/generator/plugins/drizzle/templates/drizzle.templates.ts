import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { DevNpmPackageKey, NpmPackageKey } from "../../../../../constants/packages/index.js";
import type { DatabaseScript } from "../../../core/database-scripts.js";
import { when } from "../../../core/template-utils.js";
import type { SqlDatabase } from "../../database/databases.js";
import type { TableSet } from "../../database/project-tables.js";
import type { ConfigInjection } from "../../database/sql-orm-base.js";

export const DRIZZLE_DIR = "src/database/drizzle";
export const DRIZZLE_MIGRATIONS_DIR = `${DRIZZLE_DIR}/migrations`;

/** SQL Server is only in the release candidate of Drizzle 1, and MariaDB lacks the lateral joins of its relations */
export const DRIZZLE_DATABASES = ["postgres", "mysql", "sqlite"] as const satisfies readonly SqlDatabase[];
export type DrizzleDatabase = (typeof DRIZZLE_DATABASES)[number];

export const DRIZZLE_EXTENSIONS = ["auto-migrate", "db-seed"] as const;
export type DrizzleExtension = (typeof DRIZZLE_EXTENSIONS)[number];

interface DrizzleDriver {
	dialect: string;
	/** Entry point of the driver in drizzle-orm */
	entry: string;
	databaseType: string;
	packages: NpmPackageKey[];
	devPackages: DevNpmPackageKey[];
	/** What the driver connects to, given the expression that reads the URL */
	connection: (url: string) => string;
	options: string;
	/** Method of the database that runs raw SQL */
	raw: "execute" | "run";
}

export const drizzleDrivers: Record<DrizzleDatabase, DrizzleDriver> = {
	postgres: {
		dialect: "postgresql",
		entry: "node-postgres",
		databaseType: "NodePgDatabase",
		packages: ["pg"],
		devPackages: ["@types/pg"],
		connection: (url) => url,
		options: "{ schema }",
		raw: "execute"
	},
	mysql: {
		dialect: "mysql",
		entry: "mysql2",
		databaseType: "MySql2Database",
		packages: ["mysql2"],
		devPackages: [],
		connection: (url) => url,
		options: '{ schema, mode: "default" }',
		raw: "execute"
	},
	sqlite: {
		dialect: "sqlite",
		entry: "better-sqlite3",
		databaseType: "BetterSQLite3Database",
		packages: ["better-sqlite3"],
		devPackages: ["@types/better-sqlite3"],
		connection: (url) => `${url}.replace(/^file:/, "")`,
		options: "{ schema }",
		raw: "run"
	}
};

/** Drizzle Kit reads .env by itself */
export const drizzleScripts: DatabaseScript[] = [
	{ orm: "drizzle", action: "migration:generate", command: "drizzle-kit generate" },
	{ orm: "drizzle", action: "migrate", command: "drizzle-kit migrate" },
	{ orm: "drizzle", action: "push", command: "drizzle-kit push" },
	{ orm: "drizzle", action: "studio", command: "drizzle-kit studio" }
];

export const seedScript: DatabaseScript = {
	orm: "drizzle",
	action: "seed",
	command: "nest build && node --env-file=.env dist/database/drizzle/seed.js"
};

export interface DrizzleSettings {
	database: DrizzleDatabase;
	extensions: readonly DrizzleExtension[];
	urlVariable: string;
	/** Expression with the connection URL */
	url: string;
	injection: ConfigInjection;
	/** What comes with the project: the accounts */
	tables: readonly TableSet[];
}

function moduleTemplate({ database, extensions, url, injection }: DrizzleSettings): GeneratedFile {
	const { entry, connection, options } = drizzleDrivers[database];
	const autoMigrate = extensions.includes("auto-migrate");
	const { imports, inject, parameters } = injection;
	const create = `drizzle(${connection(url)}, ${options})`;
	const factory = autoMigrate
		? `async (${parameters}) => {
        const db = ${create};
        // Written by the migration:generate command; with several instances of the app, run the migrate one in the release instead
        await migrate(db, { migrationsFolder: join(__dirname, "migrations") });
        return { db };
      }`
		: `(${parameters}) => ({ db: ${create} })`;
	return {
		name: "drizzle.module.ts",
		path: DRIZZLE_DIR,
		content: `
${autoMigrate ? 'import { join } from "node:path";\n' : ""}import { Module } from "@nestjs/common";
import { DrizzleModule } from "@nestjs/drizzle";
import { drizzle } from "drizzle-orm/${entry}";
${autoMigrate ? `import { migrate } from "drizzle-orm/${entry}/migrator";\n` : ""}${imports}
import * as schema from "./schema";

/** The database is global: inject it anywhere with @InjectDrizzle() */
@Module({
  imports: [
    DrizzleModule.forRootAsync({
      ${inject}
      useFactory: ${factory}
    })
  ]
})
export class DrizzleDatabaseModule {}
`.trim()
	};
}

const seedTemplate: GeneratedFile = {
	name: "seed.ts",
	path: DRIZZLE_DIR,
	content: `
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { getDrizzleToken } from "@nestjs/drizzle";
import { AppModule } from "../../app/app.module";
import type { Database } from "./database";

/** Fills the tables; it runs again on every seed command, so insert only what is missing */
async function seed(_db: Database): Promise<void> {
  // await _db.insert(table).values([...]);
}

/** Boots the application without HTTP, so the configuration is validated and the connection closed at the end */
async function run(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ["error", "warn"] });
  Logger.overrideLogger(["log", "error", "warn"]);
  try {
    await seed(app.get<Database>(getDrizzleToken()));
    new Logger("Seed").log("Done");
  } finally {
    await app.close();
  }
}

void run();
`.trim()
};

export function drizzleFiles(settings: DrizzleSettings): GeneratedFile[] {
	const { database, extensions, urlVariable, tables } = settings;
	const { dialect, entry, databaseType, connection } = drizzleDrivers[database];
	return [
		moduleTemplate(settings),
		{
			name: "schema.ts",
			path: DRIZZLE_DIR,
			content: `
/** Every table of the project: export the *.schema.ts of each module here */
${tables.length > 0 ? 'export * from "../../modules/auth/users.schema";' : "export {};"}
`.trim()
		},
		{
			name: "database.ts",
			path: DRIZZLE_DIR,
			content: `
import type { ${databaseType} } from "drizzle-orm/${entry}";
import type * as schema from "./schema";

/** What @InjectDrizzle() injects, with the tables of the project typed in db.query */
export type Database = ${databaseType}<typeof schema>;
`.trim()
		},
		{
			name: "drizzle.config.ts",
			path: "",
			content: `
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "${dialect}",
  schema: "./src/**/*.schema.ts",
  out: "./${DRIZZLE_MIGRATIONS_DIR}",
  dbCredentials: { url: ${connection(`process.env.${urlVariable}`)} }
});
`.trim()
		},
		...when(extensions.includes("db-seed"), seedTemplate)
	];
}
