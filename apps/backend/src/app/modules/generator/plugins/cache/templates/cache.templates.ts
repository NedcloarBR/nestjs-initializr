import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { UsageNote } from "../../../core/usage-notes.js";
import type { RedisInjection } from "../../database/templates/redis.templates.js";

export const CACHE_STORES = ["memory", "redis"] as const;
export type CacheStore = (typeof CACHE_STORES)[number];

/** How long an entry lives when the caller does not say */
const DEFAULT_CACHE_TTL_MS = "60_000";

/** Shared by every instance of the app and kept across restarts: AppModule registers it with these options */
function redisOptionsTemplate({ imports, inject, parameters, url }: RedisInjection): GeneratedFile {
	return {
		name: "cache.options.ts",
		path: "src/config",
		content: `
import { createKeyv } from "@keyv/redis";
import type { CacheModule } from "@nestjs/cache-manager";
import { Logger } from "@nestjs/common";
${imports.replace('"@/config"', '"./redis.config"')}

/** How long an entry lives when the caller does not say */
export const DEFAULT_CACHE_TTL_MS = ${DEFAULT_CACHE_TTL_MS};

/** In Redis: shared by every instance of the app, and kept across restarts */
export const cacheOptions = {
  isGlobal: true,
  ${inject}
  useFactory: (${parameters}) => {
    const redis = createKeyv(${url});
    // Without a listener, a dropped connection throws and stops the app
    redis.on("error", (error) => new Logger("Cache").error(error));
    return { ttl: DEFAULT_CACHE_TTL_MS, stores: [redis] };
  }
} satisfies Parameters<typeof CacheModule.registerAsync>[0];
`.trim()
	};
}

/** In memory a single call does it; with Redis the options live in src/config/cache.options.ts */
export function cacheRegistration(store: CacheStore, redis: RedisInjection) {
	if (store === "memory") {
		return {
			files: [],
			importArray: `CacheModule.register({ isGlobal: true, ttl: ${DEFAULT_CACHE_TTL_MS} })`,
			uses: []
		};
	}
	return {
		files: [redisOptionsTemplate(redis)],
		importArray: "CacheModule.registerAsync(cacheOptions)",
		uses: [{ name: "cacheOptions", from: "src/config/cache.options" }]
	};
}

export const CACHE_USAGE: UsageNote = {
	title: "Cache",
	text: "Inject the cache anywhere, or put `@UseInterceptors(CacheInterceptor)` on a controller to cache its GET routes.",
	code: `
import { CACHE_MANAGER, type Cache } from "@nestjs/cache-manager";
import { Inject, Injectable } from "@nestjs/common";

@Injectable()
export class RatesService {
  public constructor(@Inject(CACHE_MANAGER) private readonly cache: Cache) {}

  /** Computed once a minute, whoever asks */
  public current(): Promise<number> {
    return this.cache.wrap("rates:current", () => this.compute(), 60_000);
  }

  private async compute(): Promise<number> {
    return Math.random();
  }
}`
};
