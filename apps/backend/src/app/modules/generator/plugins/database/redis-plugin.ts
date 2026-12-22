import type { PluginConstants } from "../../../../common/interfaces/index.js";
import { ENV, SERVICE_PORTS } from "../../../../constants/generated-services.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { randomSecret } from "../../core/env-secrets.js";
import { urlConfigNamespace } from "./sql-orm-base.js";
import { REDIS_DIR, type RedisInjection, redisFiles, redisService } from "./templates/redis.templates.js";

/** Set once any module of the project uses Redis */
const REDIS_STATE = "redis:server";

/** Base of the modules that use Redis: they share one server, its variables, its config namespace and one client */
export abstract class RedisPlugin extends BasePlugin {
	protected setupRedis(): void {
		const password = randomSecret("redis");
		const port = SERVICE_PORTS.redis;
		this.setState(REDIS_STATE, true);
		this.appendEnv([
			`${ENV.redisUrl}=redis://:${password}@localhost:${port}`,
			`${ENV.redisPort}=${port}`,
			`${ENV.redisPassword}=${password}`
		]);
		this.addDocker({
			environment: [`${ENV.redisUrl}=redis://:\${${ENV.redisPassword}}@redis:${port}`],
			service: redisService
		});
		if (this.withConfig)
			this.once("config:redis", () => this.addConfigNamespace(urlConfigNamespace("redis", ENV.redisUrl)));
	}

	/**
	 * The client every module injects with `@Inject(REDIS)`. Pass what it returns to setConstants(): AppModule imports
	 * RedisModule once. BullMQ and Keyv bring connections of their own, from the same URL
	 */
	protected setupRedisClient(): PluginConstants[] {
		const constants: PluginConstants[] = [];
		this.setupRedis();
		this.addPkg("ioredis");
		this.once("redis:client", () => {
			for (const file of redisFiles(this.redisInjection)) this.createFile(file.name, file.path, file.content);
			constants.push({ import: "RedisModule", from: `${REDIS_DIR}/redis.module` });
		});
		return constants;
	}

	/** Whether a module that ran before this one uses Redis */
	protected get usesRedis(): boolean {
		return this.getState<boolean>(REDIS_STATE) ?? false;
	}

	/** Factory of a module that reads the Redis URL, from the config module or from process.env */
	protected get redisInjection(): RedisInjection {
		return this.withConfig
			? {
					imports: 'import { type RedisConfig, redisConfig } from "@/config";',
					inject: "inject: [redisConfig.KEY],",
					parameters: "config: RedisConfig",
					url: "config.url"
				}
			: { imports: "", inject: "", parameters: "", url: `process.env.${ENV.redisUrl}` };
	}
}
