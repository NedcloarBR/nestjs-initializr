import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { NpmPackageKey } from "../../../../../constants/packages/index.js";
import type { SqlDatabase } from "../../database/databases.js";
import { type ConfigInjection, SQL_SERVER_PARSER } from "../../database/sql-orm-base.js";

export const TYPEORM_DIR = "src/database/typeorm";

export const typeormDrivers: Record<SqlDatabase, { packages: NpmPackageKey[]; connection: (url: string) => string }> = {
	postgres: { packages: ["pg"], connection: (url) => `type: "postgres", url: ${url}` },
	mysql: {
		packages: ["mysql2"],
		// TypeORM drops the URL's query string, so the driver gets the RSA key retrieval of MySQL 8.4 here
		connection: (url) => `type: "mysql", url: ${url}, extra: { allowPublicKeyRetrieval: true }`
	},
	mariadb: { packages: ["mysql2"], connection: (url) => `type: "mariadb", url: ${url}` },
	sqlserver: {
		packages: ["mssql"],
		connection: (url) =>
			`type: "mssql", ...parseSqlServerUrl(${url}), options: { encrypt: true, trustServerCertificate: true }`
	},
	sqlite: {
		packages: ["better-sqlite3"],
		connection: (url) => `type: "better-sqlite3", database: ${url}.replace(/^file:/, "")`
	}
};

interface TypeOrmModuleOptions {
	database: SqlDatabase;
	injection: ConfigInjection;
	/** Expression with the connection URL */
	url: string;
	/** Schema changes only through migrations, also in development */
	migrations: boolean;
	snakeNaming: boolean;
	transactions: boolean;
}

export function typeormModuleTemplate(options: TypeOrmModuleOptions): GeneratedFile {
	const { database, injection, url, migrations, snakeNaming, transactions } = options;
	const { imports, inject, parameters, isProduction } = injection;
	const synchronize = migrations
		? `// The schema changes only through migrations: generate one after changing an entity (see the db scripts)
        synchronize: false`
		: `// Production databases change only through migrations
        synchronize: !(${isProduction})`;
	return {
		name: "typeorm.module.ts",
		path: TYPEORM_DIR,
		content: `
import { Module } from "@nestjs/common";
import { join } from "node:path";
import { TypeOrmModule } from "@nestjs/typeorm";
${imports}
${snakeNaming ? 'import { SnakeNamingStrategy } from "./snake-naming.strategy";\n' : ""}${transactions ? 'import { TransactionsModule } from "./transactions";\n' : ""}${database === "sqlserver" ? SQL_SERVER_PARSER : ""}
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      ${inject}
      useFactory: (${parameters}) => ({
        ${typeormDrivers[database].connection(url)},
        // Entities of TypeOrmModule.forFeature() join without being listed here
        autoLoadEntities: true,${snakeNaming ? "\n        namingStrategy: new SnakeNamingStrategy()," : ""}
        ${synchronize},
        // Generate them with "typeorm migration:generate"; they run on every startup, before the app listens
        migrations: [join(__dirname, "migrations", "*.js")],
        migrationsRun: true
      })
    })${transactions ? ",\n    TransactionsModule" : ""}
  ]
})
export class TypeOrmDatabaseModule {}
`.trim()
	};
}
