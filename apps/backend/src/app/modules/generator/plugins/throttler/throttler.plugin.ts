import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { RedisPlugin } from "../database/redis-plugin.js";
import {
	THROTTLER_DIR,
	THROTTLER_LIMITS,
	THROTTLER_STORAGES,
	type ThrottlerLimits,
	type ThrottlerStorageName,
	throttlerConfigNamespace,
	throttlerEnvironment,
	throttlerFiles
} from "./templates/index.js";

/**
 * Throttler Plugin - Rate limiting with @nestjs/throttler
 *
 * This plugin creates src/modules/throttler with a global guard that limits the requests of each client.
 * GraphQL requests are limited too; other execution contexts (Necord, NestWhats) are not.
 */
@Plugin({
	name: "throttler",
	displayName: "Rate Limit",
	description: "Limits the requests of each client with @nestjs/throttler",
	priority: 400,
	options: {
		limits: { multiple: false, values: THROTTLER_LIMITS, default: "single" },
		storage: { multiple: false, values: THROTTLER_STORAGES, default: "memory" }
	}
})
export class ThrottlerPlugin extends RedisPlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("throttler") ?? false;
	}

	protected onGenerate(): void {
		const limits = this.getOption<ThrottlerLimits>("limits");
		const storage = this.getOption<ThrottlerStorageName>("storage");

		this.addPkg("@nestjs/throttler");
		const redis = storage === "redis" ? this.setupRedisClient() : [];
		if (limits === "single") {
			this.appendEnv(throttlerEnvironment, "Requests each client can make in THROTTLE_TTL milliseconds");
			if (this.withConfig) this.addConfigNamespace(throttlerConfigNamespace);
		}

		const files = throttlerFiles({
			limits,
			storage,
			withGraphql: this.hasModule("graphql"),
			withConfig: this.withConfig
		});
		for (const file of files) this.createFile(file.name, file.path, file.content);

		this.addApiDocs({
			builder: ['addGlobalResponse({ status: 429, description: "Too many requests: wait the seconds in Retry-After" })']
		});
		this.setConstants([...redis, { import: "RateLimitModule", from: `${THROTTLER_DIR}/throttler.module` }]);
	}
}
