import type { ChoiceRequirements } from "../../../../common/decorators/index.js";
import type { GeneratedFile } from "../../../../common/interfaces/index.js";
import type { DevNpmPackageKey, NpmPackageKey } from "../../../../constants/packages/index.js";
import type { ComposeService } from "../../core/docker-contributions.js";
import { randomSecret } from "../../core/env-secrets.js";
import { mysqlComposeTemplate, mysqlDockerfileTemplate, mysqlGrantsTemplate } from "./templates/mysql.templates.js";
import {
	postgresComposeTemplate,
	postgresConfigTemplate,
	postgresDatabasesTemplate,
	postgresDockerfileTemplate
} from "./templates/postgres.templates.js";
import {
	sqlServerComposeTemplate,
	sqlServerDockerfileTemplate,
	sqlServerStartTemplate
} from "./templates/sqlserver.templates.js";

export const SQL_DATABASES = ["postgres", "mysql", "mariadb", "sqlserver", "sqlite"] as const;
export type SqlDatabase = (typeof SQL_DATABASES)[number];

export interface SqlDatabaseConfig {
	/** `provider` of the datasource in schema.prisma */
	provider: string;
	requires: ChoiceRequirements;
	packages: NpmPackageKey[];
	devPackages: DevNpmPackageKey[];
	adapter: {
		name: string;
		package: string;
		/** Constructor argument, given the expression that reads the connection URL */
		options: (url: string) => string;
	};
	env: string[];
	/** Folder of the database file, for databases without a server */
	dataFolder?: string;
	docker?: {
		service: ComposeService;
		/** Connection URL from inside the compose network */
		url: string;
		files: GeneratedFile[];
	};
}

const postgresPassword = randomSecret("postgres");
const sqlServerPassword = randomSecret("sqlserver");

/** MySQL and MariaDB share the wire protocol, the adapter and the way their images are configured */
function mysqlDatabase(flavor: "mysql" | "mariadb"): SqlDatabaseConfig {
	const prefix = flavor.toUpperCase();
	const password = randomSecret(flavor);
	// MySQL 8.4 sends its RSA key to clients that connect without TLS, which the driver has to accept
	const parameters = flavor === "mysql" ? "?allowPublicKeyRetrieval=true" : "";

	return {
		provider: "mysql",
		requires: { docker: true },
		packages: ["@prisma/adapter-mariadb"],
		devPackages: [],
		adapter: { name: "PrismaMariaDb", package: "@prisma/adapter-mariadb", options: (url) => url },
		env: [
			`DATABASE_URL=mysql://app:${password}@localhost:3306/mydb${parameters}`,
			`${prefix}_PORT=3306`,
			`${prefix}_USERNAME=app`,
			`${prefix}_PASSWORD=${password}`,
			`${prefix}_ROOT_PASSWORD=${randomSecret(`${flavor}-root`)}`,
			`${prefix}_DATABASE=mydb`
		],
		docker: {
			service: mysqlComposeTemplate(flavor),
			url: `mysql://\${${prefix}_USERNAME}:\${${prefix}_PASSWORD}@${flavor}:3306/\${${prefix}_DATABASE}${parameters}`,
			files: [mysqlDockerfileTemplate(flavor), mysqlGrantsTemplate(flavor)]
		}
	};
}

export const sqlDatabases: Record<SqlDatabase, SqlDatabaseConfig> = {
	postgres: {
		provider: "postgresql",
		requires: { docker: true },
		packages: ["pg", "@prisma/adapter-pg"],
		devPackages: ["@types/pg"],
		adapter: {
			name: "PrismaPg",
			package: "@prisma/adapter-pg",
			options: (url) => `{ connectionString: ${url} }`
		},
		env: [
			`DATABASE_URL=postgresql://postgres:${postgresPassword}@localhost:5432/mydb`,
			"POSTGRES_PORT=5432",
			"POSTGRES_USERNAME=postgres",
			`POSTGRES_PASSWORD=${postgresPassword}`,
			"POSTGRES_DATABASE=mydb"
		],
		docker: {
			service: postgresComposeTemplate,
			// biome-ignore lint/suspicious/noTemplateCurlyInString: docker compose fills these in
			url: "postgresql://${POSTGRES_USERNAME}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DATABASE}",
			files: [postgresDockerfileTemplate, postgresConfigTemplate, postgresDatabasesTemplate([])]
		}
	},
	mysql: mysqlDatabase("mysql"),
	mariadb: mysqlDatabase("mariadb"),
	sqlserver: {
		provider: "sqlserver",
		// tedious, its driver, has no release for Node.js 20 without known vulnerabilities (CVE-2026-150442)
		requires: { docker: true, nodeVersions: ["22", "24"] },
		packages: ["@prisma/adapter-mssql"],
		devPackages: [],
		adapter: { name: "PrismaMssql", package: "@prisma/adapter-mssql", options: (url) => url },
		env: [
			`DATABASE_URL=sqlserver://localhost:1433;database=mydb;user=sa;password=${sqlServerPassword};encrypt=true;trustServerCertificate=true`,
			"SQLSERVER_PORT=1433",
			`SQLSERVER_PASSWORD=${sqlServerPassword}`,
			"SQLSERVER_DATABASE=mydb"
		],
		docker: {
			service: sqlServerComposeTemplate,
			// biome-ignore lint/suspicious/noTemplateCurlyInString: docker compose fills these in
			url: "sqlserver://sqlserver:1433;database=${SQLSERVER_DATABASE};user=sa;password=${SQLSERVER_PASSWORD};encrypt=true;trustServerCertificate=true",
			files: [sqlServerDockerfileTemplate, sqlServerStartTemplate]
		}
	},
	sqlite: {
		provider: "sqlite",
		requires: {},
		packages: ["@prisma/adapter-better-sqlite3"],
		devPackages: [],
		adapter: {
			name: "PrismaBetterSqlite3",
			package: "@prisma/adapter-better-sqlite3",
			options: (url) => `{ url: ${url} }`
		},
		env: ["DATABASE_URL=file:./data/app.db"],
		dataFolder: "data"
	}
};
