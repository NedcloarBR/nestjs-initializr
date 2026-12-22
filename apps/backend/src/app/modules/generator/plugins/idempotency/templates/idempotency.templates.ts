import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { when } from "../../../core/template-utils.js";
import type { UsageNote } from "../../../core/usage-notes.js";
import { REDIS_IMPORT } from "../../database/templates/redis.templates.js";
import { SCHEDULED_JOB_IMPORT } from "../../schedule/templates/index.js";
import { TYPEORM_DIR } from "../../typeorm/templates/index.js";

export const IDEMPOTENCY_DIR = "src/modules/idempotency";

/** Where the records live: Redis or the PostgreSQL database (TypeORM), shared by every instance, or one's memory */
export const IDEMPOTENCY_STORES = ["redis", "typeorm", "memory"] as const;
export type IdempotencyStoreName = (typeof IDEMPOTENCY_STORES)[number];

export interface IdempotencySettings {
	store: IdempotencyStoreName;
	/** Keys get a namespace per signed-in user */
	authentication: boolean;
}

function constantsTemplate({ store }: IdempotencySettings): GeneratedFile {
	return {
		name: "idempotency.constants.ts",
		path: IDEMPOTENCY_DIR,
		content: [
			`/** How long a completed result is replayed: longer than any client keeps retrying */
export const IDEMPOTENCY_TTL = "24h";
/** How long the lock of a crashed instance blocks its key; renewed every third of it while the handler runs */
export const IDEMPOTENCY_LOCK_TTL = "60s";`,
			...when(
				store === "typeorm",
				`/** Expired rows are already ignored and reused; pruning only keeps the table small */
export const IDEMPOTENCY_PRUNE_BATCH = 1000;`
			)
		].join("\n\n")
	};
}

const redisStoreTemplate: GeneratedFile = {
	name: "redis-idempotency.store.ts",
	path: IDEMPOTENCY_DIR,
	content: `
import { Inject, Injectable } from "@nestjs/common";
import {
  type IdempotencyAcquireResult,
  IdempotencyStorage,
  type IdempotencyStore,
  type IdempotencyStoredPayload
} from "@nestjs/idempotency";
import type { Redis } from "ioredis";
${REDIS_IMPORT}

/** Creates the lock if no record exists; otherwise returns the record in the same round trip */
const ACQUIRE = \`
if redis.call("EXISTS", KEYS[1]) == 0 then
  redis.call("HSET", KEYS[1], "state", "in-flight", "fp", ARGV[1], "owner", ARGV[2])
  redis.call("PEXPIRE", KEYS[1], ARGV[3])
  return {1}
end
local r = redis.call("HMGET", KEYS[1], "state", "fp", "resp")
return {0, r[1], r[2], r[3]}
\`;

/** Turns our lock into a completed record, unless another attempt took it over */
const COMPLETE = \`
if redis.call("HGET", KEYS[1], "owner") ~= ARGV[1] then return 0 end
redis.call("HSET", KEYS[1], "state", "completed", "resp", ARGV[2])
redis.call("HDEL", KEYS[1], "owner")
redis.call("PEXPIRE", KEYS[1], ARGV[3])
return 1
\`;

const RELEASE = \`
if redis.call("HGET", KEYS[1], "owner") == ARGV[1] then
  return redis.call("DEL", KEYS[1])
end
return 0
\`;

const EXTEND = \`
if redis.call("HGET", KEYS[1], "owner") ~= ARGV[1] then return 0 end
redis.call("PEXPIRE", KEYS[1], ARGV[2])
return 1
\`;

type AcquireReply = [1] | [0, "in-flight" | "completed", string, string | null];

const recordKey = (key: string) => \`idem:\${key}\`;

/**
 * Records as hashes that Redis expires by itself: no pruning job. Give Redis maxmemory-policy noeviction, or an
 * evicted record runs the handler a second time
 */
@Injectable()
export class RedisIdempotencyStore implements IdempotencyStore {
  public constructor(
    @Inject(REDIS) private readonly redis: Redis,
    storage: IdempotencyStorage
  ) {
    storage.registerSource(this);
  }

  public async acquire(key: string, owner: string, fingerprint: string, lockTtl: number): Promise<IdempotencyAcquireResult> {
    const reply = (await this.redis.eval(ACQUIRE, 1, recordKey(key), fingerprint, owner, lockTtl)) as AcquireReply;
    if (reply[0] === 1) return { state: "acquired" };
    const [, state, storedFingerprint, response] = reply;
    return state === "completed"
      ? { state, fingerprint: storedFingerprint, response: JSON.parse(response ?? "null") as IdempotencyStoredPayload }
      : { state, fingerprint: storedFingerprint };
  }

  public async complete(key: string, owner: string, response: IdempotencyStoredPayload, ttl: number): Promise<boolean> {
    return (await this.redis.eval(COMPLETE, 1, recordKey(key), owner, JSON.stringify(response), ttl)) === 1;
  }

  public async release(key: string, owner: string): Promise<boolean> {
    return (await this.redis.eval(RELEASE, 1, recordKey(key), owner)) === 1;
  }

  public async extend(key: string, owner: string, lockTtl: number): Promise<boolean> {
    return (await this.redis.eval(EXTEND, 1, recordKey(key), owner, lockTtl)) === 1;
  }
}
`.trim()
};

const entityTemplate: GeneratedFile = {
	name: "idempotency-key.entity.ts",
	path: IDEMPOTENCY_DIR,
	content: `
import { Column, Entity, Index, PrimaryColumn } from "typeorm";

/** TypeORM returns a bigint column as a string */
const epochMs = {
  to: (value: number) => value,
  from: (value: string) => Number(value)
};

/**
 * One row per record: an in-flight lock, or a completed response. Every column states its type, so the TypeORM CLI,
 * which loads the entity without decorator metadata, sees the same schema
 */
@Entity("idempotency_keys")
@Index("idempotency_keys_expires_at_idx", ["expiresAt"])
export class IdempotencyKeyEntity {
  /** SHA-256 of the record key: keys can be longer than an index entry allows */
  @PrimaryColumn({ type: "text", name: "key_hash" })
  public keyHash!: string;

  @Column({ type: "text" })
  public key!: string;

  @Column({ type: "text" })
  public fingerprint!: string;

  /** The attempt holding the lock; null once completed */
  @Column({ type: "text", nullable: true })
  public owner!: string | null;

  /** null while in flight. json, not jsonb: jsonb rejects "\\u0000" in strings */
  @Column({ type: "json", nullable: true })
  public response!: object | null;

  /** Epoch milliseconds */
  @Column({ type: "bigint", name: "expires_at", transformer: epochMs })
  public expiresAt!: number;
}
`.trim()
};

const IDEMPOTENCY_MIGRATION = "IdempotencyKeys1790000000002";

const migrationTemplate: GeneratedFile = {
	name: "1790000000002-IdempotencyKeys.ts",
	path: `${TYPEORM_DIR}/migrations`,
	content: `
import type { MigrationInterface, QueryRunner } from "typeorm";

export class ${IDEMPOTENCY_MIGRATION} implements MigrationInterface {
  public name = "${IDEMPOTENCY_MIGRATION}";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(\`
      CREATE TABLE IF NOT EXISTS "idempotency_keys" (
        "key_hash" text NOT NULL,
        "key" text NOT NULL,
        "fingerprint" text NOT NULL,
        "owner" text,
        "response" json,
        "expires_at" bigint NOT NULL,
        CONSTRAINT "PK_idempotency_keys_key_hash" PRIMARY KEY ("key_hash")
      )
    \`);
    await queryRunner.query(
      \`CREATE INDEX IF NOT EXISTS "idempotency_keys_expires_at_idx" ON "idempotency_keys" ("expires_at")\`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(\`DROP TABLE "idempotency_keys"\`);
  }
}
`.trim()
};

const typeormStoreTemplate: GeneratedFile = {
	name: "typeorm-idempotency.store.ts",
	path: IDEMPOTENCY_DIR,
	content: `
import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";
import {
  type IdempotencyAcquireResult,
  IdempotencyStorage,
  type IdempotencyStore,
  type IdempotencyStoredPayload
} from "@nestjs/idempotency";
import { DataSource, MoreThan } from "typeorm";
import { IdempotencyKeyEntity } from "./idempotency-key.entity";

const hashOf = (key: string) => createHash("sha256").update(key).digest("hex");

/** The caller's lock, if it still holds it and it has not expired */
const ownedBy = (key: string, owner: string, now: number) => ({ keyHash: hashOf(key), owner, expiresAt: MoreThan(now) });

/** Records in PostgreSQL: each method is one statement, so the guarantees hold with any number of instances */
@Injectable()
export class TypeOrmIdempotencyStore implements IdempotencyStore {
  public constructor(
    private readonly dataSource: DataSource,
    storage: IdempotencyStorage
  ) {
    storage.registerSource(this);
  }

  public async acquire(key: string, owner: string, fingerprint: string, lockTtl: number): Promise<IdempotencyAcquireResult> {
    const hash = hashOf(key);
    // A second round only happens when the row was released or expired between the two statements
    for (let attempt = 0; attempt < 5; attempt++) {
      const now = Date.now();
      // Inserts the lock or takes over an expired row; of many concurrent callers only one gets a row back
      const { raw } = await this.dataSource
        .createQueryBuilder()
        .insert()
        .into(IdempotencyKeyEntity)
        .values({ keyHash: hash, key, fingerprint, owner, response: null, expiresAt: now + lockTtl })
        .orUpdate(["fingerprint", "owner", "response", "expires_at"], ["key_hash"], {
          overwriteCondition: { where: "idempotency_keys.expires_at <= :now", parameters: { now } }
        })
        .returning(["keyHash"])
        .updateEntity(false)
        .execute();
      if ((raw as unknown[]).length === 1) return { state: "acquired" };

      const row = await this.dataSource.manager.findOneBy(IdempotencyKeyEntity, { keyHash: hash });
      if (row && row.expiresAt > now) {
        return row.response === null
          ? { state: "in-flight", fingerprint: row.fingerprint }
          : { state: "completed", fingerprint: row.fingerprint, response: row.response as IdempotencyStoredPayload };
      }
    }
    throw new Error(\`The idempotency record for "\${key}" kept changing; try again\`);
  }

  public async complete(key: string, owner: string, response: IdempotencyStoredPayload, ttl: number): Promise<boolean> {
    const now = Date.now();
    const { affected } = await this.dataSource.manager.update(IdempotencyKeyEntity, ownedBy(key, owner, now), {
      owner: null,
      response: response as object,
      expiresAt: now + ttl
    });
    return affected === 1;
  }

  public async release(key: string, owner: string): Promise<boolean> {
    const { affected } = await this.dataSource.manager.delete(IdempotencyKeyEntity, ownedBy(key, owner, Date.now()));
    return affected === 1;
  }

  public async extend(key: string, owner: string, lockTtl: number): Promise<boolean> {
    const now = Date.now();
    const { affected } = await this.dataSource.manager.update(IdempotencyKeyEntity, ownedBy(key, owner, now), {
      expiresAt: now + lockTtl
    });
    return affected === 1;
  }

  /** Deletes up to limit expired rows */
  public async prune(limit: number): Promise<number> {
    const expired = this.dataSource.manager
      .createQueryBuilder(IdempotencyKeyEntity, "expired")
      .select("expired.keyHash")
      .where("expired.expiresAt <= :now")
      .limit(limit);
    const { affected } = await this.dataSource
      .createQueryBuilder()
      .delete()
      .from(IdempotencyKeyEntity)
      .where(\`key_hash IN (\${expired.getQuery()})\`)
      // Checks the expiry again: a row taken over since the subquery read it stays
      .andWhere("expires_at <= :now", { now: Date.now() })
      .execute();
    return affected ?? 0;
  }
}
`.trim()
};

const pruneJobTemplate: GeneratedFile = {
	name: "idempotency-prune.job.ts",
	path: IDEMPOTENCY_DIR,
	content: `
import { Injectable, Logger } from "@nestjs/common";
import { CronExpression } from "@nestjs/schedule";
${SCHEDULED_JOB_IMPORT}
import { IDEMPOTENCY_PRUNE_BATCH } from "./idempotency.constants";
import { TypeOrmIdempotencyStore } from "./typeorm-idempotency.store";

@Injectable()
export class IdempotencyPruneJob {
  private readonly logger = new Logger(IdempotencyPruneJob.name);

  public constructor(private readonly store: TypeOrmIdempotencyStore) {}

  @ScheduledJob("idempotency-prune", CronExpression.EVERY_HOUR)
  public async prune(): Promise<void> {
    const pruned = await this.store.prune(IDEMPOTENCY_PRUNE_BATCH);
    if (pruned > 0) this.logger.log(\`Pruned \${pruned} expired idempotency records\`);
  }
}
`.trim()
};

const STORE_FILES: Record<IdempotencyStoreName, { imports: string[]; providers: string[] }> = {
	redis: {
		imports: ['import { RedisIdempotencyStore } from "./redis-idempotency.store";'],
		providers: ["RedisIdempotencyStore"]
	},
	typeorm: {
		imports: [
			'import { TypeOrmModule } from "@nestjs/typeorm";',
			'import { IdempotencyKeyEntity } from "./idempotency-key.entity";',
			'import { IdempotencyPruneJob } from "./idempotency-prune.job";',
			'import { TypeOrmIdempotencyStore } from "./typeorm-idempotency.store";'
		],
		providers: ["TypeOrmIdempotencyStore", "IdempotencyPruneJob"]
	},
	memory: { imports: [], providers: [] }
};

function forRootOptions({ store, authentication }: IdempotencySettings): string {
	const entries = [
		...when(
			authentication,
			"// Runs after the guards: every signed-in user gets a namespace of their own\n      scope: { http: userScope, graphql: userScope }"
		),
		"ttl: IDEMPOTENCY_TTL",
		"lockTtl: IDEMPOTENCY_LOCK_TTL",
		...when(
			store === "memory",
			"// Records are lost on restart and not shared: choose a shared store before running in production\n      allowInMemoryStorage: true"
		)
	];
	return `{\n      ${entries.join(",\n      ")}\n    }`;
}

function moduleTemplate(settings: IdempotencySettings): GeneratedFile {
	const { store } = settings;
	const typeorm = store === "typeorm";
	const moduleImports = [
		`IdempotencyModule.forRoot(${forRootOptions(settings)})`,
		...when(typeorm, "TypeOrmModule.forFeature([IdempotencyKeyEntity])")
	];
	const { providers } = STORE_FILES[store];
	const imports = [
		'import { Module } from "@nestjs/common";',
		'import { IdempotencyModule } from "@nestjs/idempotency";',
		...STORE_FILES[store].imports,
		'import { IDEMPOTENCY_LOCK_TTL, IDEMPOTENCY_TTL } from "./idempotency.constants";',
		...when(
			settings.authentication,
			"\nconst userScope = (request: { user?: { id: string } | null }) => request.user?.id;"
		)
	];
	return {
		name: "idempotency.module.ts",
		path: IDEMPOTENCY_DIR,
		content: `
${imports.join("\n")}

/**
 * Global: its interceptor only acts on handlers marked @Idempotent(). Imported before the other modules with global
 * interceptors (authentication, resilience), so a replay is answered before any of them runs
 */
@Module({
  imports: [
    ${moduleImports.join(",\n    ")}
  ]${providers.length > 0 ? `,\n  providers: [${providers.join(", ")}]` : ""}
})
export class AppIdempotencyModule {}
`.trim()
	};
}

export function idempotencyFiles(settings: IdempotencySettings): GeneratedFile[] {
	const typeorm = settings.store === "typeorm";
	return [
		constantsTemplate(settings),
		...when(settings.store === "redis", redisStoreTemplate),
		...when(typeorm, entityTemplate, typeormStoreTemplate, pruneJobTemplate, migrationTemplate),
		moduleTemplate(settings)
	];
}

export const IDEMPOTENCY_USAGE: UsageNote = {
	title: "Idempotency",
	text: "A route with `@Idempotent()` runs once for each `Idempotency-Key` header: a client that retries gets the first answer again.",
	code: `
import { Controller, Post } from "@nestjs/common";
import { Idempotent } from "@nestjs/idempotency";

@Controller("transfers")
export class TransfersController {
  @Post()
  @Idempotent({ required: true })
  public create() {
    return { id: crypto.randomUUID() };
  }
}`
};
