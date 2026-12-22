import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { RedisPlugin } from "../database/redis-plugin.js";
import { CACHE_STORES, CACHE_USAGE, type CacheStore, cacheRegistration } from "./templates/index.js";

/**
 * Cache Plugin - @nestjs/cache-manager, in memory or in Redis (shared with BullMQ)
 *
 * Global, so any provider injects CACHE_MANAGER; CacheInterceptor caches GET responses
 */
@Plugin({
	name: "cache",
	displayName: "Cache",
	description: "Cache with @nestjs/cache-manager, in memory or in Redis",
	priority: 400,
	options: { store: { values: CACHE_STORES, default: "memory" } }
})
export class CachePlugin extends RedisPlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("cache") ?? false;
	}

	protected onGenerate(): void {
		const store = this.getOption<CacheStore>("store");
		this.addPkg("@nestjs/cache-manager");
		this.addPkg("cache-manager");
		this.addPkg("keyv");
		if (store === "redis") {
			this.addPkg("@keyv/redis");
			this.setupRedis();
		}

		const { files, importArray, uses } = cacheRegistration(store, this.redisInjection);
		for (const file of files) this.createFile(file.name, file.path, file.content);
		this.addUsage(CACHE_USAGE);
		this.setConstants({ import: "CacheModule", package: "@nestjs/cache-manager", importArray, uses });
	}
}
