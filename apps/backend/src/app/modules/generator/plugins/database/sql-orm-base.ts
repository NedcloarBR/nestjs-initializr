import type { NpmPackageKey } from "../../../../constants/packages/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { type ConfigNamespace, configNames } from "../../core/config-namespaces.js";
import { APP_DOCKER_DIR, APP_DOCKERIGNORE } from "../../core/docker-contributions.js";

import {
	DATABASE_SERVERS_STATE,
	type DatabaseServers,
	type ModuleDatabase,
	moduleDatabase,
	serverEnv,
	serverFiles
} from "./database-servers.js";
import { SQL_DATABASES, type SqlDatabase, sqlDatabases } from "./databases.js";

/** The `database` option of the ORMs: the same databases, containers and variables as Prisma */
export const sqlDatabaseOption = (values: readonly SqlDatabase[] = SQL_DATABASES) => ({
	database: {
		values,
		default: values[0],
		requires: Object.fromEntries(values.map((name) => [name, sqlDatabases[name].requires]))
	}
});

/** Base of the database modules other than Prisma: each one has a database of its own on the shared servers */
export abstract class DatabasePlugin extends BasePlugin {
	protected get database(): SqlDatabase {
		return this.getOption<SqlDatabase>("database");
	}

	/** Reads the URL in the generated code */
	protected urlExpression(urlVariable: string): string {
		return this.withConfig ? "config.url" : `process.env.${urlVariable}!`;
	}

	/** Writes the variables, files and containers of the module's database on a SQL server */
	protected setupSqlDatabase(owner: string, drivers: readonly NpmPackageKey[]): ModuleDatabase {
		const database = sqlDatabases[this.database];
		const connection = moduleDatabase(this.database, owner);
		this.setState(databaseState(owner), this.database);
		for (const driver of drivers) this.addPkg(driver);
		this.appendEnv([`${connection.urlVariable}=${connection.url}`]);
		this.appendEnv(connection.serverEnv);

		for (const file of database.docker?.files ?? []) this.createFile(file.name, file.path, file.content);
		if (connection.extraDatabase) {
			const servers = this.getState<DatabaseServers>(DATABASE_SERVERS_STATE) ?? {};
			const names = servers[this.database] ?? [];
			this.setState<DatabaseServers>(DATABASE_SERVERS_STATE, {
				...servers,
				[this.database]: [...names, connection.extraDatabase]
			});
		}
		const { dataFolder } = database;
		if (dataFolder) {
			this.once(`data-folder:${dataFolder}`, () => {
				this.createFile(".gitkeep", dataFolder, "");
				this.appendToFile("", ".gitignore", `\n# Database\n/${dataFolder}/*\n!/${dataFolder}/.gitkeep`);
				this.appendToFile(APP_DOCKER_DIR, APP_DOCKERIGNORE, `${dataFolder}/*\n!${dataFolder}/.gitkeep`);
			});
		}
		this.addDocker({
			environment: connection.dockerUrl ? [`${connection.urlVariable}=${connection.dockerUrl}`] : undefined,
			service: database.docker?.service,
			...(dataFolder && { dataFolders: [dataFolder] })
		});
		if (this.withConfig) this.addConfigNamespace(urlConfigNamespace(`${owner}-database`, connection.urlVariable));
		return connection;
	}

	/** The servers create the databases of every module, so their files wait for all of them */
	protected onAfterGenerate(): void {
		this.once("database-servers", () => {
			const servers = this.getState<DatabaseServers>(DATABASE_SERVERS_STATE) ?? {};
			for (const [database, names] of Object.entries(servers) as [SqlDatabase, string[]][]) {
				for (const file of serverFiles(database, names)) this.ctx.files.set(`${file.path}/${file.name}`, file);
				// File updates already ran, so the line goes straight into the generated .env
				const env = this.ctx.files.get("/.env");
				const lines = serverEnv(database, names);
				if (env && lines.length > 0) env.content = `${env.content}\n${lines.join("\n")}`;
			}
		});
	}

	/**
	 * Imports and factory parameters of a module that reads its URL from the config module or from process.env;
	 * `environment: false` leaves out what only `isProduction` needs
	 */
	protected configInjection(namespace: string, { environment = true } = {}): ConfigInjection {
		const { constant, type } = configNames(namespace);
		if (this.withConfig && !environment) {
			return {
				imports: `import { type ${type}, ${constant} } from "@/config";`,
				inject: `inject: [${constant}.KEY],`,
				parameters: `config: ${type}`,
				isProduction: "false"
			};
		}
		return this.withConfig
			? {
					imports: `import { type AppConfig, appConfig, type ${type}, ${constant} } from "@/config";`,
					inject: `inject: [${constant}.KEY, appConfig.KEY],`,
					parameters: `config: ${type}, app: AppConfig`,
					isProduction: "app.isProduction"
				}
			: { imports: "", inject: "", parameters: "", isProduction: 'process.env.NODE_ENV === "production"' };
	}
}

/** How a generated database module reads its settings */
export interface ConfigInjection {
	imports: string;
	inject: string;
	parameters: string;
	/** Expression that is true in production */
	isProduction: string;
}

/** State with the database a module chose, for the plugins that keep tables in it */
export const databaseState = (owner: string) => `database:${owner}`;

/** Config namespace with the connection URL of one module */
export function urlConfigNamespace(name: string, variable: string): ConfigNamespace {
	return {
		name,
		validators: ["IsNotEmpty", "IsString"],
		environment: `
  @IsString()
  @IsNotEmpty()
  public ${variable}!: string;
`,
		config: `url: env.${variable}`
	};
}

/** SQL Server URLs use Prisma's format (`sqlserver://host:port;key=value`), which other drivers do not read */
export const SQL_SERVER_PARSER = `
/** Reads the Prisma-style URL of SQL Server: sqlserver://host:port;database=...;user=...;password=... */
function parseSqlServerUrl(url: string) {
  const [address, ...pairs] = url.replace(/^sqlserver:\\/\\//, "").split(";");
  const [host, port] = address.split(":");
  const params = Object.fromEntries(
    pairs.filter(Boolean).map((pair) => [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)])
  );
  return { host, port: Number(port), database: params.database, username: params.user, password: params.password };
}
`;
