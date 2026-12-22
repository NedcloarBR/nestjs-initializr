import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { ENV, SERVICE_PORTS } from "../../../../../constants/generated-services.js";
import { COMPOSE_HARDENING, COMPOSE_LOGGING, type ComposeService } from "../../../core/docker-contributions.js";

export const REDIS_DIR = "src/database/redis";
/** What the modules that inject the shared client import */
export const REDIS_IMPORT = 'import { REDIS } from "@/database/redis/redis.constants";';

/** How a generated module reads the Redis URL: from the config module or from process.env */
export interface RedisInjection {
	imports: string;
	inject: string;
	parameters: string;
	url: string;
}

/**
 * Official image, as its own user: starting as root needs capabilities to switch users.
 * Only the volume is written, and the password comes from the environment, not from a file
 */
export const redisService: ComposeService = {
	name: "redis",
	volumes: ["redis-data"],
	definition: `
    image: redis:8.12.2-alpine3.23
    restart: unless-stopped
    user: "999:1000"
    read_only: true
${COMPOSE_HARDENING}
    command: ["sh", "-c", "exec redis-server --requirepass \\"$$REDIS_PASSWORD\\" --appendonly yes"]
    ports:
      - "127.0.0.1:\${${ENV.redisPort}:-${SERVICE_PORTS.redis}}:${SERVICE_PORTS.redis}"
    environment:
      REDIS_PASSWORD: \${${ENV.redisPassword}:?set ${ENV.redisPassword} in .env}
    volumes:
      - redis-data:/data
    healthcheck:
      test: ["CMD-SHELL", "redis-cli -a \\"$$REDIS_PASSWORD\\" --no-auth-warning ping | grep -q PONG"]
      interval: 10s
      timeout: 5s
      start_period: 10s
      retries: 5
    mem_limit: 512m
    pids_limit: 100
${COMPOSE_LOGGING}`
};

export const redisFiles = ({ imports, inject, parameters, url }: RedisInjection): GeneratedFile[] => [
	{
		name: "redis.constants.ts",
		path: REDIS_DIR,
		content: `
/** The client of the project: @Inject(REDIS) private readonly redis: Redis */
export const REDIS = Symbol("REDIS");
`.trim()
	},
	{
		name: "redis.module.ts",
		path: REDIS_DIR,
		content: `
import { Global, Inject, Logger, Module, type OnApplicationShutdown } from "@nestjs/common";
import { Redis } from "ioredis";
${imports}
import { REDIS } from "./redis.constants";

/** One connection for every module of the project, closed after all of them stopped */
@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      ${inject}
      useFactory: (${parameters}) => {
        const redis = new Redis(${url} ?? "");
        // It reconnects by itself; without a listener, each failure is printed as an unhandled error
        redis.on("error", (error) => new Logger("Redis").error(error.message || String(error)));
        return redis;
      }
    }
  ],
  exports: [REDIS]
})
export class RedisModule implements OnApplicationShutdown {
  public constructor(@Inject(REDIS) private readonly redis: Redis) {}

  public async onApplicationShutdown(): Promise<void> {
    await this.redis.quit();
  }
}
`.trim()
	}
];
