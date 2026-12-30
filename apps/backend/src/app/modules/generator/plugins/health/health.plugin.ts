import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { RedisPlugin } from "../database/redis-plugin.js";
import { databaseState } from "../database/sql-orm-base.js";
import { type DrizzleDatabase, drizzleDrivers } from "../drizzle/templates/index.js";
import { brokerOf } from "../microservices/templates/index.js";
import { throttlerLimits } from "../throttler/templates/index.js";
import {
	HEALTH_DIR,
	HEALTH_INDICATORS,
	type HealthIndicator,
	type HealthPrisma,
	healthFiles
} from "./templates/index.js";

/**
 * Health Plugin - Health check endpoint with @nestjs/terminus
 *
 * This plugin creates src/modules/health with GET /health, which checks the memory of the process and, when the
 * project has them, the database, Redis, the broker of the microservices (RabbitMQ, NATS, Kafka, MQTT), Elasticsearch, the Discord bot, the Lavalink server and the
 * WhatsApp sessions. The Docker
 * healthcheck uses it.
 */
@Plugin({
	name: "health",
	displayName: "Health Check",
	description: "Health check endpoint with @nestjs/terminus that checks the services of the project",
	// After every module that may bring a service with it
	priority: 300,
	options: { indicators: { multiple: true, values: HEALTH_INDICATORS, default: ["memory", "dependencies"] } }
})
export class HealthPlugin extends RedisPlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("health") ?? false;
	}

	protected onGenerate(): void {
		const prisma: HealthPrisma | undefined = this.hasModule("nestjs-prisma")
			? "nestjs-prisma"
			: this.hasModule("prisma-standalone")
				? "prisma-standalone"
				: undefined;
		const indicators = this.getOption<HealthIndicator[]>("indicators");
		const withRedis = this.usesRedis && indicators.includes("dependencies");
		const redis = withRedis ? this.setupRedisClient() : [];
		const drizzle = this.getState<DrizzleDatabase>(databaseState("drizzle"));
		const files = healthFiles({
			indicators,
			prisma,
			orms: (["typeorm", "sequelize", "mongoose"] as const).filter((name) => this.hasModule(name)),
			drizzle: drizzle && drizzleDrivers[drizzle].raw,
			throttler: this.hasModule("throttler") ? throttlerLimits(this.ctx.metadata) : undefined,
			withDiscord: this.hasModule("necord"),
			withLavalink: this.hasModule("necord-lavalink"),
			withWhatsApp: this.hasModule("nestwhats"),
			withElasticsearch: this.hasModule("elasticsearch"),
			withRedis,
			broker: brokerOf(this.ctx.metadata)
		});

		for (const file of files) this.createFile(file.name, file.path, file.content);

		this.addPkg("@nestjs/terminus");
		this.addDocker({ healthcheckPath: "health" });

		this.setConstants([...redis, { import: "HealthModule", from: `${HEALTH_DIR}/health.module` }]);
	}
}
