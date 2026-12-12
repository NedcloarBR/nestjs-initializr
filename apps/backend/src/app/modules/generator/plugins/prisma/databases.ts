import type { GeneratedFile } from "../../../../common/interfaces/index.js";
import type { DevNpmPackageKey, NpmPackageKey } from "../../../../constants/packages/index.js";
import { randomSecret } from "../../core/env-secrets.js";
import {
	postgresComposeTemplate,
	postgresConfigTemplate,
	postgresDockerfileTemplate
} from "./templates/postgres.templates.js";

export const PRISMA_DATABASES = ["postgres"] as const;
export type PrismaDatabase = (typeof PRISMA_DATABASES)[number];

export interface PrismaDatabaseConfig {
	/** `provider` of the datasource in schema.prisma */
	provider: string;
	packages: NpmPackageKey[];
	devPackages: DevNpmPackageKey[];
	env: string[];
	docker: {
		/** Service name in docker-compose.yml */
		service: string;
		compose: string;
		/** Connection URL from inside the compose network */
		url: string;
		files: GeneratedFile[];
	};
}

const postgresPassword = randomSecret("postgres");

export const prismaDatabases: Record<PrismaDatabase, PrismaDatabaseConfig> = {
	postgres: {
		provider: "postgresql",
		packages: ["pg", "@prisma/adapter-pg"],
		devPackages: ["@types/pg"],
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
	}
};
