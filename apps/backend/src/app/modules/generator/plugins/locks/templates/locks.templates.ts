import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { when } from "../../../core/template-utils.js";
import type { UsageNote } from "../../../core/usage-notes.js";
import { REDIS_IMPORT } from "../../database/templates/redis.templates.js";
import { TYPEORM_DIR } from "../../typeorm/templates/index.js";

export const LOCKS_DIR = "src/modules/locks";

/** Where the leases live: Redis or the PostgreSQL database (TypeORM), shared by every instance, or the memory of one */
export const LOCK_STORES = ["redis", "typeorm", "memory"] as const;
export type LockStoreName = (typeof LOCK_STORES)[number];

export interface LocksSettings {
	store: LockStoreName;
}

const constantsTemplate: GeneratedFile = {
	name: "locks.constants.ts",
	path: LOCKS_DIR,
	content: `
/** How long a lease lives without a renewal: how soon another instance takes over after a crash */
export const LOCK_TTL = "30s";
`.trim()
};

/** The migration's timestamp: fixed, so the name TypeORM records never changes between generated projects */
const LOCKS_MIGRATION = "Locks1790000000000";

const lockEntityTemplate: GeneratedFile = {
	name: "lock.entity.ts",
	path: LOCKS_DIR,
	content: `
import { Column, Entity, PrimaryColumn } from "typeorm";

/**
 * One row per lock key, read and written by TypeOrmLockStore. Every column states its type, so the TypeORM CLI,
 * which loads the entity without decorator metadata, sees the same schema
 */
@Entity("locks")
export class LockEntity {
  @PrimaryColumn({ type: "text" })
  public key!: string;

  /** The holder's id; null once released */
  @Column({ type: "text", nullable: true })
  public owner!: string | null;

  /** Drawn from locks_fencing_token_seq, which the migration creates. pg returns a bigint as a string */
  @Column({ type: "bigint", name: "fencing_token" })
  public fencingToken!: string;

  /** On the database's clock: every instance agrees on it */
  @Column({ type: "timestamptz", name: "expires_at" })
  public expiresAt!: Date;
}
`.trim()
};

const locksMigrationTemplate: GeneratedFile = {
	name: "1790000000000-Locks.ts",
	path: `${TYPEORM_DIR}/migrations`,
	content: `
import type { MigrationInterface, QueryRunner } from "typeorm";

/** The table of the distributed locks and its fencing tokens: TypeORM has no entity for a sequence */
export class ${LOCKS_MIGRATION} implements MigrationInterface {
  public name = "${LOCKS_MIGRATION}";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(\`CREATE SEQUENCE IF NOT EXISTS "locks_fencing_token_seq"\`);
    await queryRunner.query(\`
      CREATE TABLE IF NOT EXISTS "locks" (
        "key" text NOT NULL,
        "owner" text,
        "fencing_token" bigint NOT NULL,
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        CONSTRAINT "PK_locks_key" PRIMARY KEY ("key")
      )
    \`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(\`DROP TABLE "locks"\`);
    await queryRunner.query(\`DROP SEQUENCE "locks_fencing_token_seq"\`);
  }
}
`.trim()
};

const typeormStoreTemplate: GeneratedFile = {
	name: "typeorm-lock.store.ts",
	path: LOCKS_DIR,
	content: `
import { Injectable } from "@nestjs/common";
import { type LockAcquireResult, type LockStore, LocksStorage } from "@nestjs/locks";
import { DataSource } from "typeorm";
import { LockEntity } from "./lock.entity";

/** ttl from now, on the database's clock */
const EXPIRES_IN = "clock_timestamp() + :ttl * interval '1 millisecond'";

/** The lock on key, if owner still holds it: the compare-and-set of renew() and release() */
const HELD_BY = "key = :key AND owner = :owner AND expires_at > clock_timestamp()";

/**
 * Inserts the lock, or takes over a released or expired one, in one statement. The token is drawn in the SET,
 * after the row lock, so it is always greater than the key's previous one
 */
const ACQUIRE = \`
INSERT INTO locks (key, owner, fencing_token, expires_at)
VALUES ($1, $2, nextval('locks_fencing_token_seq'), clock_timestamp() + $3 * interval '1 millisecond')
ON CONFLICT (key) DO UPDATE SET
  owner = EXCLUDED.owner,
  fencing_token = greatest(nextval('locks_fencing_token_seq'), locks.fencing_token + 1),
  expires_at = clock_timestamp() + $3 * interval '1 millisecond'
WHERE locks.owner IS NULL OR locks.expires_at <= clock_timestamp()
RETURNING fencing_token
\`;

/** Leases in the application's PostgreSQL database; the fencing sequence lives in the same WAL as the rows */
@Injectable()
export class TypeOrmLockStore implements LockStore {
  public constructor(
    private readonly dataSource: DataSource,
    storage: LocksStorage
  ) {
    storage.registerSource(this);
  }

  public async acquire(key: string, owner: string, ttl: number): Promise<LockAcquireResult> {
    const [row]: { fencing_token: string }[] = await this.dataSource.query(ACQUIRE, [key, owner, ttl]);
    return row ? { acquired: true, fencingToken: Number(row.fencing_token) } : { acquired: false };
  }

  public async renew(key: string, owner: string, ttl: number): Promise<boolean> {
    const { affected } = await this.dataSource
      .createQueryBuilder()
      .update(LockEntity)
      .set({ expiresAt: () => EXPIRES_IN })
      .where(HELD_BY, { key, owner, ttl })
      .execute();
    return affected === 1;
  }

  /** Keeps the row, so the next acquire() takes the update path, whose token is drawn after the row lock */
  public async release(key: string, owner: string): Promise<boolean> {
    const { affected } = await this.dataSource
      .createQueryBuilder()
      .update(LockEntity)
      .set({ owner: null })
      .where(HELD_BY, { key, owner })
      .execute();
    return affected === 1;
  }
}
`.trim()
};

const redisStoreTemplate: GeneratedFile = {
	name: "redis-lock.store.ts",
	path: LOCKS_DIR,
	content: `
import { Inject, Injectable } from "@nestjs/common";
import { type LockAcquireResult, type LockStore, LocksStorage } from "@nestjs/locks";
import type { Redis } from "ioredis";
${REDIS_IMPORT}

/** Takes a free key, expiring on Redis's clock, and draws a fencing token from a counter that never goes back */
const ACQUIRE = \`
if redis.call("SET", KEYS[1], ARGV[1], "NX", "PX", ARGV[2]) then
  return redis.call("INCR", KEYS[2])
end
return 0
\`;

const RENEW = \`
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("PEXPIRE", KEYS[1], ARGV[2])
end
return 0
\`;

const RELEASE = \`
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
end
return 0
\`;

/** One hash tag, so the scripts also run on Redis Cluster: a lock and the counter share a slot */
const FENCING_COUNTER = "{locks}:fencing-token";
const lockKey = (key: string) => \`{locks}:key:\${key}\`;

/**
 * Leases in Redis, one Lua script per method. The fencing counter must never go back: give Redis persistence (AOF)
 * and maxmemory-policy noeviction
 */
@Injectable()
export class RedisLockStore implements LockStore {
  public constructor(
    @Inject(REDIS) private readonly redis: Redis,
    storage: LocksStorage
  ) {
    storage.registerSource(this);
  }

  public async acquire(key: string, owner: string, ttl: number): Promise<LockAcquireResult> {
    const token = Number(await this.redis.eval(ACQUIRE, 2, lockKey(key), FENCING_COUNTER, owner, ttl));
    return token > 0 ? { acquired: true, fencingToken: token } : { acquired: false };
  }

  public async renew(key: string, owner: string, ttl: number): Promise<boolean> {
    return (await this.redis.eval(RENEW, 1, lockKey(key), owner, ttl)) === 1;
  }

  public async release(key: string, owner: string): Promise<boolean> {
    return (await this.redis.eval(RELEASE, 1, lockKey(key), owner)) === 1;
  }
}
`.trim()
};

const STORE_PROVIDERS: Record<LockStoreName, { imports: string[]; providers: string }> = {
	redis: {
		imports: ['import { RedisLockStore } from "./redis-lock.store";'],
		providers: "RedisLockStore"
	},
	typeorm: {
		imports: [
			'import { TypeOrmModule } from "@nestjs/typeorm";',
			'import { LockEntity } from "./lock.entity";',
			'import { TypeOrmLockStore } from "./typeorm-lock.store";'
		],
		providers: "TypeOrmLockStore"
	},
	memory: { imports: [], providers: "" }
};

function locksModuleTemplate({ store }: LocksSettings): GeneratedFile {
	const forRoot = `LocksModule.forRoot(${
		store === "memory"
			? `{
      ttl: LOCK_TTL,
      // Excludes callers of this process only: choose a shared store before running more than one instance
      allowInMemoryStorage: true
    }`
			: "{ ttl: LOCK_TTL }"
	})`;
	const moduleImports = [forRoot, ...when(store === "typeorm", "TypeOrmModule.forFeature([LockEntity])")];
	const { providers } = STORE_PROVIDERS[store];
	const imports = [
		'import { Module } from "@nestjs/common";',
		'import { LocksModule } from "@nestjs/locks";',
		...STORE_PROVIDERS[store].imports,
		'import { LOCK_TTL } from "./locks.constants";'
	];
	return {
		name: "locks.module.ts",
		path: LOCKS_DIR,
		content: `
${imports.join("\n")}

/** LocksModule is global: any provider can inject Locks, and @OnOneInstance() works on every scheduled job */
@Module({
  imports: [${moduleImports.join(", ")}]${providers ? `,\n  providers: [${providers}]` : ""}
})
export class DistributedLocksModule {}
`.trim()
	};
}

export function locksFiles(settings: LocksSettings): GeneratedFile[] {
	return [
		constantsTemplate,
		...when(settings.store === "redis", redisStoreTemplate),
		...when(settings.store === "typeorm", lockEntityTemplate, typeormStoreTemplate, locksMigrationTemplate),
		locksModuleTemplate(settings)
	];
}

export const LOCKS_USAGE: UsageNote = {
	title: "Distributed Locks",
	text: "Only one instance of the application runs the function at a time; the others wait, or give up after `wait`.",
	code: `
import { Injectable } from "@nestjs/common";
import { Locks } from "@nestjs/locks";

@Injectable()
export class StatementsService {
  public constructor(private readonly locks: Locks) {}

  public close(month: string): Promise<void> {
    return this.locks.withLock(\`statements:\${month}\`, async () => {}, { wait: "5s" });
  }
}`
};
