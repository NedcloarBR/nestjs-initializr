import type { ChoiceRequirements } from "../../../../common/decorators/index.js";
import type { GeneratedFile } from "../../../../common/interfaces/index.js";
import type { DevNpmPackageKey, NpmPackageKey } from "../../../../constants/packages/index.js";
import { randomSecret } from "../../core/env-secrets.js";
import { mysqlComposeTemplate, mysqlDockerfileTemplate, mysqlGrantsTemplate } from "./templates/mysql.templates.js";
import {
	postgresComposeTemplate,
	postgresConfigTemplate,
	postgresDockerfileTemplate
} from "./templates/postgres.templates.js";
import { sqlServerComposeTemplate } from "./templates/sqlserver.templates.js";

export const PRISMA_DATABASES = ["postgres", "mysql", "mariadb", "sqlserver", "sqlite"] as const;
export type PrismaDatabase = (typeof PRISMA_DATABASES)[number];

export interface PrismaDatabaseConfig {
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
		/** Service name in docker-compose.yml */
		service: string;
		compose: string;
		/** Connection URL from inside the compose network */
		url: string;
		files: GeneratedFile[];
	};
}

const postgresPassword = randomSecret("postgres");
const sqlServerPassword = randomSecret("sqlserver");

/** MySQL and MariaDB share the wire protocol, the adapter and the way their images are configured */
function mysqlDatabase(flavor: "mysql" | "mariadb"): PrismaDatabaseConfig {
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
			service: flavor,
			compose: mysqlComposeTemplate(flavor),
			url: `mysql://\${${prefix}_USERNAME}:\${${prefix}_PASSWORD}@${flavor}:3306/\${${prefix}_DATABASE}${parameters}`,
			files: [mysqlDockerfileTemplate(flavor), mysqlGrantsTemplate(flavor)]
		}
	};
}

export const prismaDatabases: Record<PrismaDatabase, PrismaDatabaseConfig> = {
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
			service: "postgres",
			compose: postgresComposeTemplate,
			// biome-ignore lint/suspicious/noTemplateCurlyInString: docker compose fills these in
			url: "postgresql://${POSTGRES_USERNAME}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DATABASE}",
			files: [postgresDockerfileTemplate, postgresConfigTemplate]
		}
	},
	mysql: mysqlDatabase("mysql"),
	mariadb: mysqlDatabase("mariadb"),
	sqlserver: {
		provider: "sqlserver",
		requires: { docker: true },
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
			service: "sqlserver",
			compose: sqlServerComposeTemplate,
			// biome-ignore lint/suspicious/noTemplateCurlyInString: docker compose fills these in
			url: "sqlserver://sqlserver:1433;database=${SQLSERVER_DATABASE};user=sa;password=${SQLSERVER_PASSWORD};encrypt=true;trustServerCertificate=true",
			files: []
		}
	},
	sqlite: {
		provider: "sqlite",
		// better-sqlite3 does not support Node.js 21
		requires: { nodeVersions: ["20", "22", "23", "24"] },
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
