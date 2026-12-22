import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { REDIS_IMPORT } from "../../database/templates/redis.templates.js";
import { type BrokerTransport, transportEnums, transportTypes } from "../../microservices/templates/index.js";
import type { ThrottlerLimits } from "../../throttler/templates/index.js";

export const HEALTH_DIR = "src/modules/health";

/** What GET /health checks: the process memory, the free disk, and the services the project uses */
export const HEALTH_INDICATORS = ["memory", "disk", "dependencies"] as const;
export type HealthIndicator = (typeof HEALTH_INDICATORS)[number];

export type HealthPrisma = "nestjs-prisma" | "prisma-standalone";

/** ORMs whose connection Terminus pings by itself */
export type HealthOrm = "typeorm" | "sequelize" | "mongoose";

const ormIndicators: Record<HealthOrm, string> = {
	typeorm: "TypeOrmHealthIndicator",
	sequelize: "SequelizeHealthIndicator",
	mongoose: "MongooseHealthIndicator"
};

function ormCheck(orm: HealthOrm): HealthCheck {
	return {
		imports: [],
		terminus: [ormIndicators[orm]],
		parameters: [`private readonly ${orm}: ${ormIndicators[orm]}`],
		check: `() => this.${orm}.pingCheck("${orm}")`
	};
}

export interface HealthOptions {
	indicators: readonly HealthIndicator[];
	prisma?: HealthPrisma;
	/** Each database module has its own connection, checked under its name */
	orms?: readonly HealthOrm[];
	/** Method of the Drizzle database that runs raw SQL, when the project uses Drizzle */
	drizzle?: "execute" | "run";
	/** Load balancers ask often: the route has no limit */
	throttler?: ThrottlerLimits;
	withDiscord: boolean;
	withLavalink: boolean;
	withWhatsApp: boolean;
	withElasticsearch?: boolean;
	withRedis?: boolean;
	/** Broker of the microservices transport */
	broker?: BrokerTransport;
}

interface HealthCheck {
	imports: string[];
	terminus: string[];
	parameters: string[];
	check: string;
	comment?: string;
}

function prismaCheck(prisma: HealthPrisma): HealthCheck {
	const nestjsPrisma = prisma === "nestjs-prisma";
	return {
		imports: nestjsPrisma
			? [
					'import type { CustomPrismaService } from "nestjs-prisma";',
					'import { PRISMA_SERVICE } from "@/database/prisma/prisma.constants";',
					'import type { PrismaClientType } from "@/database/prisma/prisma.extension";'
				]
			: ['import { PrismaService } from "@/database/prisma/prisma.service";'],
		terminus: ["PrismaHealthIndicator"],
		parameters: [
			"private readonly prismaHealth: PrismaHealthIndicator",
			nestjsPrisma
				? "@Inject(PRISMA_SERVICE) private readonly prisma: CustomPrismaService<PrismaClientType>"
				: "private readonly prisma: PrismaService"
		],
		check: `() => this.prismaHealth.pingCheck("database", ${nestjsPrisma ? "this.prisma.client" : "this.prisma"})`
	};
}

const drizzleCheck = (method: "execute" | "run"): HealthCheck => ({
	imports: [
		'import { InjectDrizzle } from "@nestjs/drizzle";',
		'import { sql } from "drizzle-orm";',
		'import type { Database } from "@/database/drizzle/database";'
	],
	terminus: ["HealthIndicatorService"],
	parameters: ["@InjectDrizzle() private readonly drizzle: Database"],
	check: `async () => {
        const indicator = this.indicators.check("drizzle");
        try {
          await this.drizzle.${method}(sql\`select 1\`);
          return indicator.up();
        } catch {
          return indicator.down();
        }
      }`
});

const discordCheck: HealthCheck = {
	imports: ['import { Client } from "discord.js";'],
	terminus: ["HealthIndicatorService"],
	parameters: ["private readonly discord: Client"],
	check: `() => {
        const indicator = this.indicators.check("discord");
        return this.discord.isReady() ? indicator.up({ ping: this.discord.ws.ping }) : indicator.down();
      }`
};

const lavalinkCheck: HealthCheck = {
	imports: ['import { LavalinkManager } from "lavalink-client";'],
	terminus: ["HealthIndicatorService"],
	parameters: ["private readonly lavalink: LavalinkManager"],
	check: `() => {
        const indicator = this.indicators.check("lavalink");
        return this.lavalink.useable ? indicator.up() : indicator.down();
      }`
};

const elasticsearchCheck: HealthCheck = {
	imports: ['import { ElasticsearchService } from "@nestjs/elasticsearch";'],
	terminus: ["HealthIndicatorService"],
	parameters: ["private readonly elasticsearch: ElasticsearchService"],
	check: `async () => {
        const indicator = this.indicators.check("elasticsearch");
        return (await this.elasticsearch.ping().catch(() => false)) ? indicator.up() : indicator.down();
      }`
};

const redisCheck: HealthCheck = {
	imports: ['import type { Redis } from "ioredis";', REDIS_IMPORT],
	terminus: ["HealthIndicatorService"],
	parameters: ["@Inject(REDIS) private readonly redis: Redis"],
	comment: "// The client queues commands while it reconnects, so a ping alone would wait instead of failing",
	check: `() => {
        const indicator = this.indicators.check("redis");
        return this.redis.status === "ready" ? indicator.up() : indicator.down();
      }`
};

/** Connects to the broker with the options of the app, as a client */
function brokerCheck(broker: BrokerTransport): HealthCheck {
	const type = transportTypes[broker];
	return {
		imports: [
			`import { type ${type}, Transport } from "@nestjs/microservices";`,
			'import { microserviceOptions } from "@/config/microservices.options";'
		],
		terminus: ["MicroserviceHealthIndicator"],
		parameters: ["private readonly microservice: MicroserviceHealthIndicator"],
		check: `() => this.microservice.pingCheck<${type}>("${broker}", { ...microserviceOptions(), transport: Transport.${transportEnums[broker]} })`
	};
}

const whatsappCheck: HealthCheck = {
	imports: ['import { NestWhatsHealthIndicator } from "nestwhats";'],
	terminus: [],
	parameters: ["private readonly whatsapp: NestWhatsHealthIndicator"],
	comment:
		"// Down while a session waits for its QR code: the bot cannot answer until it is scanned, so the container shows unhealthy",
	check: '() => this.whatsapp.isHealthy("whatsapp")'
};

const memoryCheck: HealthCheck = {
	imports: [],
	terminus: ["MemoryHealthIndicator"],
	parameters: ["private readonly memory: MemoryHealthIndicator"],
	comment: "// A heap this large usually means a leak",
	check: '() => this.memory.checkHeap("memory_heap", MEMORY_HEAP_LIMIT_BYTES)'
};

const diskCheck: HealthCheck = {
	imports: [],
	terminus: ["DiskHealthIndicator"],
	parameters: ["private readonly disk: DiskHealthIndicator"],
	comment: "// Logs, uploads and databases start failing once the disk is full",
	check: '() => this.disk.checkStorage("disk", { path: DISK_PATH, thresholdPercent: DISK_THRESHOLD_PERCENT })'
};

function dependencyChecks({
	prisma,
	orms = [],
	drizzle,
	withDiscord,
	withLavalink,
	withWhatsApp,
	withElasticsearch,
	withRedis,
	broker
}: HealthOptions): HealthCheck[] {
	return [
		...(prisma ? [prismaCheck(prisma)] : []),
		...orms.map(ormCheck),
		...(drizzle ? [drizzleCheck(drizzle)] : []),
		...(withRedis ? [redisCheck] : []),
		...(broker ? [brokerCheck(broker)] : []),
		...(withElasticsearch ? [elasticsearchCheck] : []),
		...(withDiscord ? [discordCheck] : []),
		...(withLavalink ? [lavalinkCheck] : []),
		...(withWhatsApp ? [whatsappCheck] : [])
	];
}

function healthController(options: HealthOptions): string {
	const { throttler, indicators } = options;
	const checks = [
		...(indicators.includes("memory") ? [memoryCheck] : []),
		...(indicators.includes("disk") ? [diskCheck] : []),
		...(indicators.includes("dependencies") ? dependencyChecks(options) : [])
	];
	const constants = [
		...(indicators.includes("disk") ? ["DISK_PATH", "DISK_THRESHOLD_PERCENT"] : []),
		...(indicators.includes("memory") ? ["MEMORY_HEAP_LIMIT_BYTES"] : [])
	];
	const terminus = [...new Set(["HealthCheck", "HealthCheckService", ...checks.flatMap((c) => c.terminus)])].sort();
	const usesIndicators = terminus.includes("HealthIndicatorService");
	const parameters = [
		"private readonly health: HealthCheckService",
		...(usesIndicators ? ["private readonly indicators: HealthIndicatorService"] : []),
		...checks.flatMap((c) => c.parameters)
	];
	const lines = [...checks.flatMap(({ comment, check }) => [...(comment ? [comment] : []), check])];

	const imports = [
		`import { Controller, Get${parameters.some((parameter) => parameter.startsWith("@Inject(")) ? ", Inject" : ""} } from "@nestjs/common";`,
		`import { ${terminus.join(", ")} } from "@nestjs/terminus";`,
		...(throttler ? ['import { SkipThrottle } from "@nestjs/throttler";'] : []),
		...(throttler === "tiered" ? ['import { EVERY_LIMIT } from "@/modules/throttler/throttler.constants";'] : []),
		...checks.flatMap((c) => c.imports),
		...(constants.length > 0 ? [`import { ${constants.join(", ")} } from "./health.constants";`] : [])
	];

	return `
${imports.join("\n")}

/** Answers 503 when a check fails, so load balancers and Docker know the app is not working */
@Controller("health")${throttler ? `\n@SkipThrottle(${throttler === "tiered" ? "EVERY_LIMIT" : ""})` : ""}
export class HealthController {
  public constructor(
    ${parameters.join(",\n    ")}
  ) {}

  @Get()
  @HealthCheck()
  public check() {
    return this.health.check([
      ${lines.map((line, index) => (line.startsWith("//") || index === lines.length - 1 ? line : `${line},`)).join("\n      ")}
    ]);
  }
}
`.trim();
}

function constantsTemplate(indicators: readonly HealthIndicator[]): GeneratedFile | undefined {
	const sections = [
		...(indicators.includes("memory")
			? ["/** Above this heap the API reports down */\nexport const MEMORY_HEAP_LIMIT_BYTES = 300 * 1024 * 1024;"]
			: []),
		...(indicators.includes("disk")
			? [
					'/** Down once this share of the disk holding DISK_PATH is used */\nexport const DISK_PATH = "/";\nexport const DISK_THRESHOLD_PERCENT = 0.9;'
				]
			: [])
	];
	return sections.length > 0
		? { name: "health.constants.ts", path: HEALTH_DIR, content: sections.join("\n\n") }
		: undefined;
}

export function healthFiles(options: HealthOptions): GeneratedFile[] {
	const withPrismaModule = options.indicators.includes("dependencies") && options.prisma === "prisma-standalone";
	const constants = constantsTemplate(options.indicators);
	return [
		...(constants ? [constants] : []),
		{ name: "health.controller.ts", path: HEALTH_DIR, content: healthController(options) },
		{
			name: "health.module.ts",
			path: HEALTH_DIR,
			content: `
import { Module } from "@nestjs/common";
import { TerminusModule } from "@nestjs/terminus";
${withPrismaModule ? 'import { PrismaModule } from "@/database/prisma/prisma.module";\n' : ""}import { HealthController } from "./health.controller";

@Module({
  imports: [TerminusModule${withPrismaModule ? ", PrismaModule" : ""}],
  controllers: [HealthController]
})
export class HealthModule {}
`.trim()
		}
	];
}
