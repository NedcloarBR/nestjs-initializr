import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { RedisPlugin } from "../database/redis-plugin.js";
import {
	IDEMPOTENCY_DIR,
	IDEMPOTENCY_STORES,
	IDEMPOTENCY_USAGE,
	type IdempotencyStoreName,
	idempotencyFiles
} from "./templates/index.js";

/**
 * Idempotency Plugin - @nestjs/idempotency: each Idempotency-Key runs the handler once, and retries get its result
 *
 * Records in Redis or PostgreSQL (TypeORM), separated per user with authentication
 */
@Plugin({
	name: "idempotency",
	displayName: "Idempotency Keys",
	description:
		"Safe retries of POST routes with Idempotency-Key and @nestjs/idempotency, records in Redis or PostgreSQL",
	// Before authentication and resilience: the global interceptor of the module imported first runs outermost
	priority: 405,
	options: {
		idempotencyStore: {
			multiple: false,
			values: IDEMPOTENCY_STORES,
			default: "redis",
			// The store's acquire() relies on PostgreSQL's ON CONFLICT ... RETURNING
			requires: { typeorm: { option: { module: "typeorm", name: "database", values: ["postgres"] } } }
		}
	}
})
export class IdempotencyPlugin extends RedisPlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("idempotency") ?? false;
	}

	protected onGenerate(): void {
		const store = this.getOption<IdempotencyStoreName>("idempotencyStore");

		this.addPkg("@nestjs/idempotency");
		const redis = store === "redis" ? this.setupRedisClient() : [];

		const files = idempotencyFiles({ store, authentication: this.hasModule("authentication") });
		for (const file of files) this.createFile(file.name, file.path, file.content);

		this.addApiDocs({
			rules: [
				{
					on: "@Idempotent(",
					add: [
						'ApiHeader({ name: "Idempotency-Key", required: true, description: "A value of yours, new for each operation; repeat it to retry", schema: { type: "string", format: "uuid" } })'
					]
				}
			]
		});
		this.addUsage(IDEMPOTENCY_USAGE);
		this.setConstants([...redis, { import: "AppIdempotencyModule", from: `${IDEMPOTENCY_DIR}/idempotency.module` }]);
	}
}
