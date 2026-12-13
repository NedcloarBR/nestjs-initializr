import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { ENV, SERVICE_PORTS } from "../../../../../constants/generated-services.js";
import type { ConfigNamespace } from "../../../core/config-namespaces.js";
import { COMPOSE_HARDENING, COMPOSE_LOGGING, type ComposeService } from "../../../core/docker-contributions.js";

/** Database the connection URL points at; MongoDB creates it on the first write */
export const MONGODB_DATABASE = "mydb";

const port = SERVICE_PORTS.mongodb;

/** Official image, already non-root; it only writes to its volume and /tmp, so the rest stays read-only */
export const mongoService: ComposeService = {
	name: "mongodb",
	volumes: ["mongodb-data"],
	definition: `
    image: mongo:8.3
    restart: unless-stopped
    # The mongodb user of the image: starting as root needs capabilities to switch users
    user: "999:999"
    read_only: true
${COMPOSE_HARDENING}
    ports:
      - "127.0.0.1:\${${ENV.mongodbPort}:-${port}}:${port}"
    environment:
      MONGO_INITDB_ROOT_USERNAME: \${${ENV.mongodbUsername}:?set ${ENV.mongodbUsername} in .env}
      MONGO_INITDB_ROOT_PASSWORD: \${${ENV.mongodbPassword}:?set ${ENV.mongodbPassword} in .env}
    volumes:
      - mongodb-data:/data/db
    tmpfs:
      - /tmp
      - /data/configdb
    healthcheck:
      test: ["CMD", "mongosh", "--quiet", "--eval", "db.adminCommand('ping').ok"]
      interval: 10s
      timeout: 5s
      start_period: 20s
      retries: 5
    mem_limit: 1g
    pids_limit: 300
${COMPOSE_LOGGING}`
};

export const mongoConfigNamespace: ConfigNamespace = {
	name: "mongoose-database",
	validators: ["IsNotEmpty", "IsString"],
	environment: `
  @IsString()
  @IsNotEmpty()
  public ${ENV.mongodbUrl}!: string;
`,
	config: `url: env.${ENV.mongodbUrl}`
};

export function mongoUrl(credentials: string, host: string): string {
	return `mongodb://${credentials}@${host}:${port}/${MONGODB_DATABASE}?authSource=admin`;
}

/** Schemas registered with MongooseModule.forFeature() use this connection; AppModule registers it with these options */
export function mongooseOptionsTemplate(withConfig: boolean): GeneratedFile {
	return {
		name: "mongoose.options.ts",
		path: "src/config",
		content: `
import type { MongooseModule } from "@nestjs/mongoose";
${withConfig ? 'import { type MongooseDatabaseConfig, mongooseDatabaseConfig } from "./mongoose-database.config";' : ""}

/** The connection that schemas registered with MongooseModule.forFeature() use */
export const mongooseOptions = {
  ${
		withConfig
			? "inject: [mongooseDatabaseConfig.KEY],\n  useFactory: (config: MongooseDatabaseConfig) => ({ uri: config.url })"
			: `useFactory: () => ({ uri: process.env.${ENV.mongodbUrl} })`
	}
} satisfies Parameters<typeof MongooseModule.forRootAsync>[0];
`.trim()
	};
}
