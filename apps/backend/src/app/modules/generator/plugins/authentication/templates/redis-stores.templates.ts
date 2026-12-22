import type { GeneratedFile } from "../../../../../common/interfaces/index.js";

export const AUTH_DIR = "src/modules/auth";

export const redisSessionStoreTemplate: GeneratedFile = {
	name: "redis-session.store.ts",
	path: AUTH_DIR,
	content: `
import { AuthenticationStorage, type SessionRecord, type SessionStore } from "@nestjs/authentication";
import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { REDIS } from "@/database/redis/redis.constants";
import { AuthRedisKey } from "./auth.constants";

/** Moves lastActiveAt forward only, and only while the session exists: a request must not revive a signed-out session */
const TOUCH = \`
if redis.call("EXISTS", KEYS[1]) == 0 then return 0 end
if tonumber(redis.call("HGET", KEYS[1], "lastActiveAt")) >= tonumber(ARGV[1]) then return 0 end
redis.call("HSET", KEYS[1], "lastActiveAt", ARGV[1])
return 1
\`;

type StoredSession = Omit<SessionRecord, "createdAt" | "expiresAt" | "lastActiveAt" | "extra"> & {
  createdAt: string;
  expiresAt: string;
};

/** One hash per session that expires with it, plus a set per user for "sign out everywhere" */
@Injectable()
export class RedisSessionStore implements SessionStore {
  public constructor(
    @Inject(REDIS) private readonly redis: Redis,
    storage: AuthenticationStorage
  ) {
    storage.registerSource({ sessions: this });
  }

  public async getSession(id: string): Promise<SessionRecord | undefined> {
    const hash = await this.redis.hgetall(AuthRedisKey.session(id));
    return hash.record ? toRecord(hash) : undefined;
  }

  public async createSession({ extra: _extra, ...record }: SessionRecord): Promise<void> {
    const stored: StoredSession = {
      ...record,
      createdAt: record.createdAt.toISOString(),
      expiresAt: record.expiresAt.toISOString()
    };
    const key = AuthRedisKey.session(record.id);
    await this.redis
      .multi()
      .hset(key, { record: JSON.stringify(stored), userId: record.userId, lastActiveAt: record.lastActiveAt.getTime() })
      // Relative to createdAt, so the clocks of the app and of Redis need not agree; SessionService checks expiry anyway
      .pexpire(key, Math.max(1, record.expiresAt.getTime() - record.createdAt.getTime()))
      .sadd(AuthRedisKey.userSessions(record.userId), record.id)
      .exec();
  }

  public async touchSession(id: string, lastActiveAt: Date): Promise<void> {
    await this.redis.eval(TOUCH, 1, AuthRedisKey.session(id), lastActiveAt.getTime());
  }

  /** DEL counts what it removed, so of two rotations (or a rotation and a sign-out) only one wins */
  public async deleteSession(id: string): Promise<boolean> {
    const userId = await this.redis.hget(AuthRedisKey.session(id), "userId");
    const deleted = await this.redis.del(AuthRedisKey.session(id));
    if (userId) await this.redis.srem(AuthRedisKey.userSessions(userId), id);
    return deleted > 0;
  }

  public async listUserSessions(userId: string): Promise<SessionRecord[]> {
    const ids = await this.redis.smembers(AuthRedisKey.userSessions(userId));
    const hashes = await Promise.all(ids.map((id) => this.redis.hgetall(AuthRedisKey.session(id))));
    const gone = ids.filter((_id, index) => !hashes[index].record);
    if (gone.length > 0) await this.redis.srem(AuthRedisKey.userSessions(userId), ...gone);
    return hashes.filter((hash) => hash.record).map(toRecord);
  }

  public async deleteUserSessions(userId: string): Promise<void> {
    const ids = await this.redis.smembers(AuthRedisKey.userSessions(userId));
    await this.redis.del(...ids.map(AuthRedisKey.session), AuthRedisKey.userSessions(userId));
  }
}

function toRecord(hash: Record<string, string>): SessionRecord {
  const stored = JSON.parse(hash.record) as StoredSession;
  return {
    ...stored,
    createdAt: new Date(stored.createdAt),
    expiresAt: new Date(stored.expiresAt),
    lastActiveAt: new Date(Number(hash.lastActiveAt))
  };
}
`.trim()
};

export const redisRefreshTokenStoreTemplate: GeneratedFile = {
	name: "redis-refresh-token.store.ts",
	path: AUTH_DIR,
	content: `
import { AuthenticationStorage, type RefreshTokenRecord, type RefreshTokenStore } from "@nestjs/authentication";
import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { REDIS } from "@/database/redis/redis.constants";
import { AuthRedisKey } from "./auth.constants";

/** Sets usedAt only on an existing, unused token: of two refreshes at once, exactly one wins */
const MARK_USED = \`
if redis.call("HEXISTS", KEYS[1], "record") == 0 then return 0 end
if redis.call("HEXISTS", KEYS[1], "usedAt") == 1 then return 0 end
redis.call("HSET", KEYS[1], "usedAt", ARGV[1])
return 1
\`;

/** The revocation lives as long as the family could: tokens of the family saved later stay revoked too */
const REVOKE = \`
local ttl = redis.call("PTTL", KEYS[1])
if ttl < 1 then ttl = tonumber(ARGV[1]) end
redis.call("SET", KEYS[2], "1", "PX", ttl)
\`;

/** Fallback lifetime of a revocation whose family was already gone: the default absolute lifetime of a family */
const MAX_FAMILY_TTL_MS = 90 * 24 * 60 * 60 * 1000;

type StoredToken = Omit<RefreshTokenRecord, "createdAt" | "expiresAt" | "familyExpiresAt" | "usedAt"> & {
  createdAt: string;
  expiresAt: string;
  familyExpiresAt: string;
};

/**
 * Refresh tokens in Redis: one hash per token (its id is already a hash of the token), kept until its family
 * expires so a reused token is still recognized, plus a key per family and a set of families per user
 */
@Injectable()
export class RedisRefreshTokenStore implements RefreshTokenStore {
  public constructor(
    @Inject(REDIS) private readonly redis: Redis,
    storage: AuthenticationStorage
  ) {
    storage.registerSource({ refreshTokens: this });
  }

  public async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const hash = await this.redis.hgetall(AuthRedisKey.refreshToken(id));
    if (!hash.record) return undefined;
    const stored = JSON.parse(hash.record) as StoredToken;
    return {
      ...stored,
      createdAt: new Date(stored.createdAt),
      expiresAt: new Date(stored.expiresAt),
      familyExpiresAt: new Date(stored.familyExpiresAt),
      ...(hash.usedAt && { usedAt: new Date(Number(hash.usedAt)) })
    };
  }

  public async saveRefreshToken({ usedAt, ...record }: RefreshTokenRecord): Promise<void> {
    const stored: StoredToken = {
      ...record,
      createdAt: record.createdAt.toISOString(),
      expiresAt: record.expiresAt.toISOString(),
      familyExpiresAt: record.familyExpiresAt.toISOString()
    };
    // Relative to createdAt, so the clocks of the app and of Redis need not agree
    const ttl = Math.max(1, record.familyExpiresAt.getTime() - record.createdAt.getTime());
    await this.redis
      .multi()
      .hset(AuthRedisKey.refreshToken(record.id), {
        record: JSON.stringify(stored),
        ...(usedAt ? { usedAt: usedAt.getTime() } : {})
      })
      .pexpire(AuthRedisKey.refreshToken(record.id), ttl)
      .set(AuthRedisKey.refreshFamily(record.familyId), record.userId, "PX", ttl)
      .sadd(AuthRedisKey.userRefreshFamilies(record.userId), record.familyId)
      // As long as the longest family: NX for a new set, which has no expiry, and GT for the others
      .pexpire(AuthRedisKey.userRefreshFamilies(record.userId), ttl, "NX")
      .pexpire(AuthRedisKey.userRefreshFamilies(record.userId), ttl, "GT")
      .exec();
  }

  public async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    return (await this.redis.eval(MARK_USED, 1, AuthRedisKey.refreshToken(id), at.getTime())) === 1;
  }

  public async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await this.redis.eval(
      REVOKE,
      2,
      AuthRedisKey.refreshFamily(familyId),
      AuthRedisKey.refreshRevoked(familyId),
      MAX_FAMILY_TTL_MS
    );
  }

  public async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    return (await this.redis.exists(AuthRedisKey.refreshRevoked(familyId))) === 1;
  }

  /** Only the families the user has now: one started after this call is not revoked */
  public async revokeUserRefreshTokens(userId: string): Promise<void> {
    const families = await this.redis.smembers(AuthRedisKey.userRefreshFamilies(userId));
    await Promise.all(families.map((familyId) => this.revokeRefreshTokenFamily(familyId)));
    if (families.length > 0) await this.redis.srem(AuthRedisKey.userRefreshFamilies(userId), ...families);
  }
}
`.trim()
};
