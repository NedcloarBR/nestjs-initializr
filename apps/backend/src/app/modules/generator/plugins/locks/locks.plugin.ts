import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { RedisPlugin } from "../database/redis-plugin.js";
import { LOCK_STORES, LOCKS_DIR, LOCKS_USAGE, type LockStoreName, locksFiles } from "./templates/index.js";

/**
 * Locks Plugin - @nestjs/locks: a scheduled job, or any code, on one instance at a time
 *
 * Leases renewed while their holder lives, with fencing tokens
 */
@Plugin({
	name: "locks",
	displayName: "Distributed Locks",
	description: "Runs scheduled jobs on one instance at a time with @nestjs/locks, with leases in Redis or PostgreSQL",
	priority: 380,
	options: {
		lockStore: {
			multiple: false,
			values: LOCK_STORES,
			default: "redis",
			// The store's acquire() relies on a PostgreSQL sequence and ON CONFLICT
			requires: { typeorm: { option: { module: "typeorm", name: "database", values: ["postgres"] } } }
		}
	}
})
export class LocksPlugin extends RedisPlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("locks") ?? false;
	}

	protected onGenerate(): void {
		const store = this.getOption<LockStoreName>("lockStore");

		this.addPkg("@nestjs/locks");
		const redis = store === "redis" ? this.setupRedisClient() : [];

		const files = locksFiles({ store });
		for (const file of files) this.createFile(file.name, file.path, file.content);

		this.addUsage(LOCKS_USAGE);
		this.setConstants([...redis, { import: "DistributedLocksModule", from: `${LOCKS_DIR}/locks.module` }]);
	}
}
