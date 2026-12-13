import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { when } from "../../../core/template-utils.js";
import type { MetadataDTO } from "../../../dtos/metadata.dto.js";
import type { RedisInjection } from "../../database/templates/redis.templates.js";

export const QUEUE_DIR = "src/modules/queue";

export const BULLMQ_EXTENSIONS = ["board"] as const;
export type BullMqExtension = (typeof BULLMQ_EXTENSIONS)[number];

/** Whether the project has Bull Board, where each queue registers itself */
export const hasQueueBoard = ({ modules = [], moduleOptions }: MetadataDTO): boolean =>
	modules.includes("bullmq") && [moduleOptions?.bullmq?.extensions ?? []].flat().includes("board");

export interface BullMqSettings {
	board: boolean;
	/** Jobs join the trace of who added them */
	openTelemetry: boolean;
	fastify: boolean;
	redis: RedisInjection;
}

export const boardEnvironment = (password: string) => ["BULL_BOARD_USERNAME=admin", `BULL_BOARD_PASSWORD=${password}`];

const constantsTemplate: GeneratedFile = {
	name: "queue.constants.ts",
	path: QUEUE_DIR,
	content: `
/** Under the global prefix, behind Basic auth */
export const BULL_BOARD_ROUTE = "/queues";
`.trim()
};

const boardAuthTemplate: GeneratedFile = {
	name: "board-auth.middleware.ts",
	path: QUEUE_DIR,
	content: `
import { timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

const matches = (given: string, expected: string) => {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

/**
 * Basic auth for Bull Board: it is mounted outside the controllers, so guards (authentication included) never see
 * its requests. Without BULL_BOARD_PASSWORD the dashboard stays closed
 */
export function boardAuth(request: IncomingMessage, response: ServerResponse, next: () => void): void {
  const username = process.env.BULL_BOARD_USERNAME ?? "admin";
  const password = process.env.BULL_BOARD_PASSWORD;
  const [scheme, encoded] = (request.headers.authorization ?? "").split(" ");
  const [givenUser, ...rest] = Buffer.from(encoded ?? "", "base64").toString().split(":");
  if (password && scheme === "Basic" && matches(givenUser, username) && matches(rest.join(":"), password)) {
    next();
    return;
  }
  response.statusCode = 401;
  response.setHeader("WWW-Authenticate", 'Basic realm="queues"');
  response.end();
}
`.trim()
};

function moduleTemplate({ board, openTelemetry, fastify, redis }: BullMqSettings): GeneratedFile {
	const adapter = fastify ? "FastifyAdapter" : "ExpressAdapter";
	const importLines = [
		'import { BullModule } from "@nestjs/bullmq";',
		...when(
			board,
			`import { ${adapter} } from "@bull-board/${fastify ? "fastify" : "express"}";`,
			'import { BullBoardModule } from "@bull-board/nestjs";'
		),
		'import { Module } from "@nestjs/common";',
		...when(openTelemetry, 'import { BullMQOtel } from "bullmq-otel";'),
		...when(redis.imports !== "", redis.imports),
		...when(
			board,
			'import { boardAuth } from "./board-auth.middleware";',
			'import { BULL_BOARD_ROUTE } from "./queue.constants";'
		)
	];
	const moduleImports = [
		`BullModule.forRootAsync({
      ${redis.inject}
      useFactory: (${redis.parameters}) => ({
        connection: { url: ${redis.url} }${
					openTelemetry
						? `,
        // A job is a span of the trace that added it, and its duration and failures are metrics
        telemetry: new BullMQOtel({ enableMetrics: true })`
						: ""
				}
      })
    })`,
		...when(board, `BullBoardModule.forRoot({ route: BULL_BOARD_ROUTE, adapter: ${adapter}, middleware: boardAuth })`)
	];
	return {
		name: "queue.module.ts",
		path: QUEUE_DIR,
		content: `
${importLines.join("\n")}

/** The connection of every queue. Each module registers its own with BullModule.registerQueue()${board ? ", and shows it in the\n * dashboard with BullBoardModule.forFeature()" : ""} */
@Module({
  imports: [
    ${moduleImports.join(",\n    ")}
  ]
})
export class QueueModule {}
`.trim()
	};
}

export const bullMqFiles = (settings: BullMqSettings): GeneratedFile[] => [
	...when(settings.board, constantsTemplate, boardAuthTemplate),
	moduleTemplate(settings)
];
