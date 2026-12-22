import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { storedTables } from "../database/project-tables.js";
import { DatabasePlugin, sqlDatabaseOption } from "../database/sql-orm-base.js";
import {
	DRIZZLE_DATABASES,
	DRIZZLE_DIR,
	DRIZZLE_EXTENSIONS,
	type DrizzleDatabase,
	type DrizzleExtension,
	drizzleDrivers,
	drizzleFiles,
	drizzleMigrationFiles,
	drizzleScripts,
	seedScript
} from "./templates/index.js";

/**
 * Drizzle Plugin - SQL databases with the official @nestjs/drizzle
 *
 * The tables are declared in *.schema.ts files next to the module that uses them. Drizzle Kit writes a SQL migration
 * for each schema change, which the application can apply on startup.
 */
@Plugin({
	name: "drizzle",
	displayName: "Drizzle ORM",
	description: "SQL databases with Drizzle ORM: PostgreSQL, MySQL or SQLite",
	priority: 800,
	options: {
		...sqlDatabaseOption(DRIZZLE_DATABASES),
		extensions: {
			multiple: true,
			optional: true,
			values: DRIZZLE_EXTENSIONS,
			default: ["auto-migrate"]
		}
	}
})
export class DrizzlePlugin extends DatabasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("drizzle") ?? false;
	}

	protected onGenerate(): void {
		const database = this.database as DrizzleDatabase;
		const extensions = this.getOption<DrizzleExtension[]>("extensions");
		const tables = storedTables(this.ctx, "drizzle");
		const driver = drizzleDrivers[database];
		const { urlVariable } = this.setupSqlDatabase("drizzle", ["@nestjs/drizzle", "drizzle-orm", ...driver.packages]);
		for (const name of driver.devPackages) this.addDevPkg(name);
		this.addDevPkg("drizzle-kit");

		const files = [
			...drizzleFiles({
				database,
				extensions,
				urlVariable,
				url: this.urlExpression(urlVariable),
				injection: this.configInjection("drizzle-database", { environment: false }),
				tables
			}),
			...drizzleMigrationFiles(database, tables)
		];
		for (const file of files) this.createFile(file.name, file.path, file.content);
		this.addAsset("database/drizzle/migrations/**/*");

		for (const script of drizzleScripts) this.addDatabaseScript(script);
		if (extensions.includes("db-seed")) this.addDatabaseScript(seedScript);

		this.setConstants({ import: "DrizzleDatabaseModule", from: `${DRIZZLE_DIR}/drizzle.module` });
	}
}
