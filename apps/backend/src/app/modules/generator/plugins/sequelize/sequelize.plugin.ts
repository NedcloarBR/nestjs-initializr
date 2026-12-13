import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { DatabasePlugin, sqlDatabaseOption } from "../database/sql-orm-base.js";
import { sequelizeDrivers, sequelizeOptionsTemplate } from "./templates/index.js";

/**
 * Sequelize Plugin - SQL databases with @nestjs/sequelize and sequelize-typescript
 *
 * Models registered with SequelizeModule.forFeature() load by themselves. Their tables are
 * created at startup; changing the columns of an existing one takes a migration.
 */
@Plugin({
	name: "sequelize",
	displayName: "Sequelize",
	description: "SQL databases with Sequelize: PostgreSQL, MySQL, MariaDB, SQL Server or SQLite",
	priority: 800,
	options: sqlDatabaseOption()
})
export class SequelizePlugin extends DatabasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("sequelize") ?? false;
	}

	protected onGenerate(): void {
		const { urlVariable } = this.setupSqlDatabase("sequelize", [
			"@nestjs/sequelize",
			"sequelize",
			"sequelize-typescript",
			...sequelizeDrivers[this.database].packages
		]);
		const options = sequelizeOptionsTemplate({
			database: this.database,
			injection: this.configInjection("sequelize-database", { environment: false }),
			url: this.urlExpression(urlVariable)
		});

		this.createFile(options.name, options.path, options.content);
		this.setConstants({
			import: "SequelizeModule",
			package: "@nestjs/sequelize",
			importArray: "SequelizeModule.forRootAsync(sequelizeOptions)",
			uses: [{ name: "sequelizeOptions", from: "src/config/sequelize.options" }]
		});
	}
}
