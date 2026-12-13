import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { ConfigNamespace } from "../../../core/config-namespaces.js";
import { COMMON_GUARDS_DIR } from "../../../core/project-layout.js";
import { when } from "../../../core/template-utils.js";
import type { MetadataDTO } from "../../../dtos/metadata.dto.js";
import { REDIS_IMPORT } from "../../database/templates/redis.templates.js";

export const THROTTLER_DIR = "src/modules/throttler";

/** One limit per client, or three at once against bursts, short spikes and sustained load */
export const THROTTLER_LIMITS = ["single", "tiered"] as const;
export type ThrottlerLimits = (typeof THROTTLER_LIMITS)[number];

/** The limits of a project with the throttler, for the modules that set one on their routes */
export const throttlerLimits = ({ moduleOptions }: MetadataDTO): ThrottlerLimits =>
	moduleOptions?.throttler?.limits === "tiered" ? "tiered" : "single";

/** Where the hit counters live: each instance's memory, or Redis to share them between instances */
export const THROTTLER_STORAGES = ["memory", "redis"] as const;
export type ThrottlerStorageName = (typeof THROTTLER_STORAGES)[number];

export interface ThrottlerSettings {
	limits: ThrottlerLimits;
	storage: ThrottlerStorageName;
	withGraphql: boolean;
	withConfig: boolean;
}

export const throttlerConfigNamespace: ConfigNamespace = {
	name: "throttler",
	validators: ["IsNumberString"],
	environment: `
  @IsNumberString()
  public THROTTLE_TTL!: string;

  @IsNumberString()
  public THROTTLE_LIMIT!: string;
`,
	config: `
  ttl: Number(env.THROTTLE_TTL),
  limit: Number(env.THROTTLE_LIMIT)
`
};

export const throttlerEnvironment = ["THROTTLE_TTL=60000", "THROTTLE_LIMIT=100"];

function constantsTemplate(limits: ThrottlerLimits): GeneratedFile {
	const content =
		limits === "tiered"
			? `
export enum ThrottlerName {
  SHORT = "short",
  MEDIUM = "medium",
  LONG = "long"
}

/** A request counts against every limit; @Throttle({ [ThrottlerName.SHORT]: { limit, ttl } }) changes one for a route */
export const THROTTLER_LIMITS = [
  { name: ThrottlerName.SHORT, ttl: 1000, limit: 3 },
  { name: ThrottlerName.MEDIUM, ttl: 10_000, limit: 20 },
  { name: ThrottlerName.LONG, ttl: 60_000, limit: 100 }
];

/** For @SkipThrottle(): without it, the decorator only skips a limit named "default", and here there is none */
export const EVERY_LIMIT = {
  [ThrottlerName.SHORT]: true,
  [ThrottlerName.MEDIUM]: true,
  [ThrottlerName.LONG]: true
};
`
			: `
/** Requests each client can make in THROTTLE_TTL milliseconds, when the environment does not say */
export const DEFAULT_THROTTLE_TTL_MS = 60_000;
export const DEFAULT_THROTTLE_LIMIT = 100;
`;
	return { name: "throttler.constants.ts", path: THROTTLER_DIR, content: content.trim() };
}

function guardTemplate(withGraphql: boolean): GeneratedFile {
	const contexts = withGraphql ? '["http", "graphql"]' : '["http"]';
	const graphql = `

  /**
   * Mercurius passes the Fastify reply, Apollo only the request: Express links it to its response, Fastify does not,
   * so Apollo on Fastify answers without the limit headers
   */
  protected override getRequestResponse(context: ExecutionContext) {
    if (context.getType<GqlContextType>() !== "graphql") return super.getRequestResponse(context);
    const { req, res, reply } = GqlExecutionContext.create(context).getContext();
    const request = req ?? reply.request;
    return { req: request, res: res ?? reply ?? request.res ?? { header: () => undefined } };
  }`;
	return {
		name: "throttler.guard.ts",
		path: COMMON_GUARDS_DIR,
		content: `
import { type ExecutionContext, Injectable } from "@nestjs/common";
${withGraphql ? 'import { type GqlContextType, GqlExecutionContext } from "@nestjs/graphql";\n' : ""}import { ThrottlerGuard } from "@nestjs/throttler";

/** Limits the requests of each client; other contexts, such as bot events, are not limited */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  public override canActivate(context: ExecutionContext): Promise<boolean> {
    if (!${contexts}.includes(context.getType())) return Promise.resolve(true);
    return super.canActivate(context);
  }${withGraphql ? graphql : ""}
}
`.trim()
	};
}

const redisStorageTemplate: GeneratedFile = {
	name: "redis-throttler.storage.ts",
	path: THROTTLER_DIR,
	content: `
import type { ThrottlerStorage } from "@nestjs/throttler";
import type { Redis } from "ioredis";

/**
 * One script, so concurrent requests of every instance count once each: a fixed window of ttl milliseconds and,
 * past the limit, a block of blockDuration milliseconds
 */
const INCREMENT = \`
local blocked = redis.call("PTTL", KEYS[2])
if blocked > 0 then
  return { tonumber(redis.call("GET", KEYS[1]) or "0"), math.max(redis.call("PTTL", KEYS[1]), 0), 1, blocked }
end
local hits = redis.call("INCR", KEYS[1])
if hits == 1 then redis.call("PEXPIRE", KEYS[1], ARGV[1]) end
local window = redis.call("PTTL", KEYS[1])
if hits > tonumber(ARGV[2]) then
  local block = math.max(tonumber(ARGV[3]), 1)
  redis.call("SET", KEYS[2], "1", "PX", block)
  return { hits, window, 1, block }
end
return { hits, window, 0, 0 }
\`;

/** Not exported by @nestjs/throttler */
type ThrottlerStorageRecord = Awaited<ReturnType<ThrottlerStorage["increment"]>>;

const seconds = (milliseconds: number) => Math.max(0, Math.ceil(milliseconds / 1000));

/** Hit counters shared by every instance of the API */
export class RedisThrottlerStorage implements ThrottlerStorage {
  public constructor(private readonly redis: Redis) {}

  public async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string
  ): Promise<ThrottlerStorageRecord> {
    const prefix = \`throttler:\${throttlerName}:\${key}\`;
    const [totalHits, window, isBlocked, block] = (await this.redis.eval(
      INCREMENT,
      2,
      \`\${prefix}:hits\`,
      \`\${prefix}:blocked\`,
      ttl,
      limit,
      blockDuration
    )) as [number, number, number, number];
    return {
      totalHits,
      timeToExpire: seconds(window),
      isBlocked: isBlocked === 1,
      timeToBlockExpire: seconds(block)
    };
  }
}
`.trim()
};

function throttlers({ limits, withConfig }: ThrottlerSettings): string {
	if (limits === "tiered") return "THROTTLER_LIMITS";
	return withConfig
		? "[{ ttl: config.ttl, limit: config.limit }]"
		: `[
          {
            ttl: Number(process.env.THROTTLE_TTL ?? DEFAULT_THROTTLE_TTL_MS),
            limit: Number(process.env.THROTTLE_LIMIT ?? DEFAULT_THROTTLE_LIMIT)
          }
        ]`;
}

interface Injection {
	token: string;
	parameter: string;
	imports: string[];
}

/** What the factory of ThrottlerModule receives: its config, and the Redis client of the project */
function injections({ limits, storage, withConfig }: ThrottlerSettings): Injection[] {
	return [
		...when(limits === "single" && withConfig, {
			token: "throttlerConfig.KEY",
			parameter: "config: ThrottlerConfig",
			imports: ['import { type ThrottlerConfig, throttlerConfig } from "@/config";']
		}),
		...when(storage === "redis", {
			token: "REDIS",
			parameter: "redis: Redis",
			imports: ['import type { Redis } from "ioredis";', REDIS_IMPORT]
		})
	];
}

function constantImports({ limits, withConfig }: ThrottlerSettings): string[] {
	if (limits === "tiered") return ['import { THROTTLER_LIMITS } from "./throttler.constants";'];
	return withConfig ? [] : ['import { DEFAULT_THROTTLE_LIMIT, DEFAULT_THROTTLE_TTL_MS } from "./throttler.constants";'];
}

function moduleTemplate(settings: ThrottlerSettings): GeneratedFile {
	const useRedis = settings.storage === "redis";
	const injected = injections(settings);
	const imports = [
		'import { Module } from "@nestjs/common";',
		'import { APP_GUARD } from "@nestjs/core";',
		'import { ThrottlerModule } from "@nestjs/throttler";',
		...injected.flatMap((injection) => injection.imports),
		...constantImports(settings),
		...(useRedis ? ['import { RedisThrottlerStorage } from "./redis-throttler.storage";'] : []),
		'import { AppThrottlerGuard } from "@/common/guards/throttler.guard";'
	];
	const options = useRedis
		? `({
        throttlers: ${throttlers(settings)},
        storage: new RedisThrottlerStorage(redis)
      })`
		: throttlers(settings);
	const inject = injected.length > 0 ? `inject: [${injected.map(({ token }) => token).join(", ")}],\n      ` : "";
	return {
		name: "throttler.module.ts",
		path: THROTTLER_DIR,
		content: `
${imports.join("\n")}

/** Every route is limited; use @SkipThrottle(${settings.limits === "tiered" ? "EVERY_LIMIT" : ""}) or @Throttle() to change it for a controller or a route */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      ${inject}useFactory: (${injected.map(({ parameter }) => parameter).join(", ")}) => ${options}
    })
  ],
  providers: [{ provide: APP_GUARD, useClass: AppThrottlerGuard }]
})
export class RateLimitModule {}
`.trim()
	};
}

export function throttlerFiles(settings: ThrottlerSettings): GeneratedFile[] {
	const constants = constantsTemplate(settings.limits);
	const needsConstants = settings.limits === "tiered" || !settings.withConfig;
	return [
		...(needsConstants ? [constants] : []),
		guardTemplate(settings.withGraphql),
		...(settings.storage === "redis" ? [redisStorageTemplate] : []),
		moduleTemplate(settings)
	];
}
