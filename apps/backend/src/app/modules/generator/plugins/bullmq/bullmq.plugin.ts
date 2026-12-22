import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { randomSecret } from "../../core/env-secrets.js";
import { RedisPlugin } from "../database/redis-plugin.js";
import {
	BULLMQ_EXTENSIONS,
	type BullMqExtension,
	boardEnvironment,
	bullMqFiles,
	QUEUE_DIR
} from "./templates/index.js";

/**
 * BullMQ Plugin - job queues in Redis with @nestjs/bullmq
 *
 * Optionally comes with the Bull Board dashboard
 */
@Plugin({
	name: "bullmq",
	displayName: "BullMQ",
	description: "Job queues in Redis with BullMQ",
	priority: 400,
	options: {
		extensions: {
			multiple: true,
			optional: true,
			values: BULLMQ_EXTENSIONS,
			default: [],
			// Bull Board has adapters for Express and Fastify only
			requires: { board: { platforms: ["express", "fastify"] } }
		}
	}
})
export class BullMqPlugin extends RedisPlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("bullmq") ?? false;
	}

	protected onGenerate(): void {
		const extensions = this.getOption<BullMqExtension[]>("extensions");
		const board = extensions.includes("board");
		this.setupRedis();
		this.addPkg("@nestjs/bullmq");
		this.addPkg("bullmq");
		// BullMQ 6 no longer installs a Redis client; with connection options it uses ioredis
		this.addPkg("ioredis");
		const openTelemetry = this.hasModule("opentelemetry");
		if (openTelemetry) this.addPkg("bullmq-otel");
		if (board) {
			this.addPkg("@bull-board/api");
			this.addPkg("@bull-board/nestjs");
			this.addPkg(this.isFastify ? "@bull-board/fastify" : "@bull-board/express");
			this.appendEnv(boardEnvironment(randomSecret("bull-board")), "Basic auth of Bull Board, at /queues");
		}

		const files = bullMqFiles({
			board,
			openTelemetry,
			fastify: this.isFastify,
			redis: this.redisInjection
		});
		for (const file of files) this.createFile(file.name, file.path, file.content);

		const context = this.hasRequestContext;
		this.addUsage({
			title: "Queues (BullMQ)",
			text: `Each module registers its own queue${board ? ", and shows it in the dashboard at `/queues` with `BullBoardModule.forFeature()`" : ""}. Add jobs with \`@InjectQueue("reports")\`.`,
			code: `
import { BullModule, Processor, WorkerHost } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import type { Job } from "bullmq";
${context ? 'import { runAsJob } from "@/modules/context/request-context";\n' : ""}
@Processor("reports")
export class ReportsProcessor extends WorkerHost {
  public ${context ? "" : "async "}process(job: Job<{ month: string }>): Promise<void> {${
		context
			? `
    // What it logs has the name of the job and an id
    return runAsJob("reports", async () => {});
  `
			: ""
	}}
}

@Module({
  imports: [BullModule.registerQueue({ name: "reports" })],
  providers: [ReportsProcessor]
})
export class ReportsModule {}`
		});

		this.setConstants({ import: "QueueModule", from: `${QUEUE_DIR}/queue.module` });
	}
}
