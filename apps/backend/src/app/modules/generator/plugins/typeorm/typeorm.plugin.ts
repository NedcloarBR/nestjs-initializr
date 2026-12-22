import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { DatabasePlugin, sqlDatabaseOption } from "../database/sql-orm-base.js";
import { paginationFiles } from "../database/templates/pagination.templates.js";
import {
	migrationScripts,
	paginateTemplate,
	seedScript,
	TYPEORM_DIR,
	TYPEORM_EXTENSIONS,
	type TypeOrmExtension,
	typeormDrivers,
	typeormExtensionFiles,
	typeormModuleTemplate
} from "./templates/index.js";

/**
 * TypeORM Plugin - SQL databases with @nestjs/typeorm
 *
 * Entities registered with TypeOrmModule.forFeature() load by themselves. The schema follows them outside
 * production; production databases change through migrations.
 */
@Plugin({
	name: "typeorm",
	displayName: "TypeORM",
	description: "SQL databases with TypeORM: PostgreSQL, MySQL, MariaDB, SQL Server or SQLite",
	priority: 800,
	options: {
		...sqlDatabaseOption(),
		extensions: {
			multiple: true,
			optional: true,
			values: TYPEORM_EXTENSIONS,
			default: ["migrations", "list-pagination"]
		}
	}
})
export class TypeOrmPlugin extends DatabasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("typeorm") ?? false;
	}

	protected onGenerate(): void {
		const { urlVariable } = this.setupSqlDatabase("typeorm", [
			"@nestjs/typeorm",
			"typeorm",
			...typeormDrivers[this.database].packages
		]);
		const extensions = this.getOption<TypeOrmExtension[]>("extensions");
		const has = (extension: TypeOrmExtension) => extensions.includes(extension);
		const module = typeormModuleTemplate({
			database: this.database,
			injection: this.configInjection("typeorm-database", { environment: !has("migrations") }),
			url: this.urlExpression(urlVariable),
			migrations: has("migrations"),
			snakeNaming: has("snake-naming"),
			transactions: has("transactions")
		});
		const files = [
			module,
			...typeormExtensionFiles({
				database: this.database,
				urlVariable,
				extensions,
				requestContext: this.hasRequestContext
			})
		];
		for (const file of files) this.createFile(file.name, file.path, file.content);

		if (has("migrations")) for (const script of migrationScripts) this.addDatabaseScript(script);
		if (has("seeds")) this.addDatabaseScript(seedScript);
		if (has("transactions")) {
			this.addPkg("nestjs-cls");
			this.addPkg("@nestjs-cls/transactional");
			this.addPkg("@nestjs-cls/transactional-adapter-typeorm");
		}
		if (has("list-pagination")) {
			this.once("pagination", () => {
				for (const file of [...paginationFiles(["paginate"]), paginateTemplate]) {
					this.createFile(file.name, file.path, file.content);
				}
			});
			this.addPkg("class-validator");
			this.addPkg("class-transformer");
		}

		this.setConstants({ import: "TypeOrmDatabaseModule", from: `${TYPEORM_DIR}/typeorm.module` });
	}
}
