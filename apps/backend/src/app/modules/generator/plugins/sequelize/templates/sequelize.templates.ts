import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { NpmPackageKey } from "../../../../../constants/packages/index.js";
import type { SqlDatabase } from "../../database/databases.js";
import { type ConfigInjection, SQL_SERVER_PARSER } from "../../database/sql-orm-base.js";

export const sequelizeDrivers: Record<SqlDatabase, { packages: NpmPackageKey[]; connection: (url: string) => string }> =
	{
		postgres: { packages: ["pg", "pg-hstore"], connection: (url) => `dialect: "postgres", uri: ${url}` },
		mysql: { packages: ["mysql2"], connection: (url) => `dialect: "mysql", uri: ${url}` },
		mariadb: {
			packages: ["mariadb"],
			connection: (url) => `dialect: "mariadb", uri: ${url}.replace(/^mysql:/, "mariadb:")`
		},
		sqlserver: {
			packages: ["tedious"],
			connection: (url) =>
				`dialect: "mssql", ...parseSqlServerUrl(${url}), dialectOptions: { options: { encrypt: true, trustServerCertificate: true } }`
		},
		sqlite: { packages: ["sqlite3"], connection: (url) => `dialect: "sqlite", storage: ${url}.replace(/^file:/, "")` }
	};

interface SequelizeModuleOptions {
	database: SqlDatabase;
	injection: ConfigInjection;
	/** Expression with the connection URL */
	url: string;
}

export function sequelizeOptionsTemplate({ database, injection, url }: SequelizeModuleOptions): GeneratedFile {
	const { imports, inject, parameters } = injection;
	return {
		name: "sequelize.options.ts",
		path: "src/config",
		content: `
import type { SequelizeModule } from "@nestjs/sequelize";
${imports}
${database === "sqlserver" ? SQL_SERVER_PARSER : ""}
/** The connection of the models; AppModule registers it with these options */
export const sequelizeOptions = {
  ${inject}
  useFactory: (${parameters}) => ({
    ${sequelizeDrivers[database].connection(url)},
    // Models of SequelizeModule.forFeature() join without being listed here
    autoLoadModels: true,
    // Creates the tables that are missing, and never changes or drops one: that takes a migration
    synchronize: true,
    logging: false
  })
} satisfies Parameters<typeof SequelizeModule.forRootAsync>[0];
`.trim()
	};
}
