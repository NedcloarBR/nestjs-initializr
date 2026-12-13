import type { GeneratedFile } from "../../../../common/interfaces/index.js";
import type { SqlDatabase } from "./databases.js";
import { sqlDatabases } from "./databases.js";
import { mysqlGrantsTemplate } from "./templates/mysql.templates.js";
import { postgresDatabasesTemplate } from "./templates/postgres.templates.js";

/** Databases each server type holds besides the default one (`mydb`, Prisma's), by the module that owns them */
export const DATABASE_SERVERS_STATE = "database:servers";
export type DatabaseServers = Partial<Record<SqlDatabase, string[]>>;

const DEFAULT_DATABASE = "mydb";

/** Where one module keeps its data: Prisma the default database, other modules one named after them */
export interface ModuleDatabase {
	/** Variable with the connection URL */
	urlVariable: string;
	/** URL from the host, for .env */
	url: string;
	/** URL inside the compose network */
	dockerUrl?: string;
	/** Server variables (port, user, passwords), shared by every module on the same server */
	serverEnv: string[];
	/** Database created for the module on a shared server; none for Prisma and SQLite */
	extraDatabase?: string;
}

export function moduleDatabase(database: SqlDatabase, owner: string): ModuleDatabase {
	const config = sqlDatabases[database];
	const [urlLine, ...serverEnv] = config.env;
	const hostUrl = urlLine.slice(urlLine.indexOf("=") + 1);
	if (owner === "prisma") {
		return { urlVariable: "DATABASE_URL", url: hostUrl, dockerUrl: config.docker?.url, serverEnv };
	}
	const name = owner.replace(/-/g, "_");
	const url =
		database === "sqlite"
			? hostUrl.replace(/app\.db$/, `${name}.db`)
			: hostUrl
					.replace(`/${DEFAULT_DATABASE}`, `/${name}`)
					.replace(`database=${DEFAULT_DATABASE};`, `database=${name};`);
	return {
		urlVariable: `${name.toUpperCase()}_DATABASE_URL`,
		url,
		// The default database comes from a variable of the server; the module's own one has a fixed name
		dockerUrl: config.docker?.url
			.replace(/\/\$\{[A-Z]+_DATABASE\}/, `/${name}`)
			.replace(/database=\$\{SQLSERVER_DATABASE\};/, `database=${name};`),
		serverEnv,
		extraDatabase: database === "sqlite" ? undefined : name
	};
}

/** SQL Server reads the databases to create from .env, since its image runs no initialization scripts */
export function serverEnv(database: SqlDatabase, names: readonly string[]): string[] {
	return database === "sqlserver" ? [`SQLSERVER_DATABASES=${names.join(",")}`] : [];
}

/** Files of a server that change with the databases of the other modules, written once every module ran */
export function serverFiles(database: SqlDatabase, names: readonly string[]): GeneratedFile[] {
	if (database === "postgres") return [postgresDatabasesTemplate(names)];
	if (database === "mysql" || database === "mariadb") return [mysqlGrantsTemplate(database, names)];
	return [];
}
