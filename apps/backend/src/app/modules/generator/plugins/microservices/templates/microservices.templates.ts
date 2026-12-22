import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { ENV, SERVICE_PORTS } from "../../../../../constants/generated-services.js";
import { type MainType, PLATFORM_ADAPTERS } from "../../../../../constants/platforms.js";
import { BOOTSTRAP_ORDER, type BootstrapStep } from "../../../core/bootstrap-steps.js";
import { COMPOSE_HARDENING, COMPOSE_LOGGING, type ComposeService } from "../../../core/docker-contributions.js";
import type { UsageNote } from "../../../core/usage-notes.js";
import type { MetadataDTO } from "../../../dtos/metadata.dto.js";

export const MICROSERVICE_TRANSPORTS = ["tcp", "redis", "rabbitmq"] as const;
export type MicroserviceTransport = (typeof MICROSERVICE_TRANSPORTS)[number];

/** Whether the project talks to RabbitMQ, for its health check */
export const isRabbitmqProject = ({ modules = [], moduleOptions }: MetadataDTO): boolean =>
	modules.includes("microservices") && moduleOptions?.microservices?.transport === "rabbitmq";

/** Next to the options of the other modules registered in one call */
export const MICROSERVICES_DIR = "src/config";

/** Official image, as its own user: starting as root needs capabilities to switch users */
export const rabbitmqService: ComposeService = {
	name: "rabbitmq",
	volumes: ["rabbitmq-data"],
	definition: `
    image: rabbitmq:4.4.2-alpine
    restart: unless-stopped
    user: "100:101"
    read_only: true
${COMPOSE_HARDENING}
    ports:
      - "127.0.0.1:\${${ENV.rabbitmqPort}:-${SERVICE_PORTS.rabbitmq}}:${SERVICE_PORTS.rabbitmq}"
    environment:
      RABBITMQ_DEFAULT_USER: \${${ENV.rabbitmqUsername}:-app}
      RABBITMQ_DEFAULT_PASS: \${${ENV.rabbitmqPassword}:?set ${ENV.rabbitmqPassword} in .env}
    volumes:
      - rabbitmq-data:/var/lib/rabbitmq
    tmpfs:
      - /tmp
    healthcheck:
      test: ["CMD", "rabbitmq-diagnostics", "-q", "ping"]
      interval: 10s
      timeout: 10s
      start_period: 30s
      retries: 5
    mem_limit: 512m
    pids_limit: 300
${COMPOSE_LOGGING}`
};

/** How the app connects to the broker, read from the environment when main.ts starts it */
const transportOptions: Record<MicroserviceTransport, string> = {
	tcp: `return {
    transport: Transport.TCP,
    options: { host: "0.0.0.0", port: Number(process.env.${ENV.microservicePort} ?? ${SERVICE_PORTS.microservice}) }
  };`,
	redis: `const url = new URL(process.env.${ENV.redisUrl} ?? "redis://localhost:${SERVICE_PORTS.redis}");
  return {
    transport: Transport.REDIS,
    options: { host: url.hostname, port: Number(url.port || ${SERVICE_PORTS.redis}), password: decodeURIComponent(url.password) || undefined }
  };`,
	rabbitmq: `return {
    transport: Transport.RMQ,
    options: {
      urls: [process.env.${ENV.rabbitmqUrl} ?? "amqp://localhost:${SERVICE_PORTS.rabbitmq}"],
      queue: RMQ_QUEUE,
      // Survives a restart of the broker, with the messages still waiting in it
      queueOptions: { durable: true }
    }
  };`
};

const transportTypes: Record<MicroserviceTransport, string> = {
	tcp: "TcpOptions",
	redis: "RedisOptions",
	rabbitmq: "RmqOptions"
};

/** Hybrid app: the transport starts right before the HTTP server */
export function microservicesStep(mainType: MainType): BootstrapStep {
	const { application } = PLATFORM_ADAPTERS[mainType];
	return {
		order: BOOTSTRAP_ORDER.microservices,
		file: {
			name: "microservices.ts",
			exports: ["startMicroservices"],
			content: `
import type { ${application} } from "@nestjs/platform-${mainType}";
import { microserviceOptions } from "@/config/microservices.options";

export async function startMicroservices(app: ${application}): Promise<void> {
  app.connectMicroservice(microserviceOptions());
  await app.startAllMicroservices();
}
`.trim()
		},
		call: "await startMicroservices(app);"
	};
}

/** Shared by main.ts, which opens the transport, and by the health check */
export const microservicesOptionsTemplate = (transport: MicroserviceTransport): GeneratedFile => ({
	name: "microservices.options.ts",
	path: MICROSERVICES_DIR,
	content: `
import { type ${transportTypes[transport]}, Transport } from "@nestjs/microservices";
${
	transport === "rabbitmq"
		? `
/** Queue the handlers consume; every instance of the app shares it */
const RMQ_QUEUE = "app";
`
		: ""
}
/** A function, since the environment is loaded after this file is imported */
export function microserviceOptions(): ${transportTypes[transport]} {
  ${transportOptions[transport]}
}
`.trim()
});

export const MICROSERVICES_USAGE: UsageNote = {
	title: "Microservices",
	text: "Messages and events arrive at controllers, next to the HTTP routes, with `@MessagePattern()` and `@EventPattern()`.",
	code: `
import { Controller } from "@nestjs/common";
import { EventPattern, MessagePattern, Payload } from "@nestjs/microservices";

@Controller()
export class NumbersController {
  /** Request and response: the caller waits for the answer */
  @MessagePattern("numbers.sum")
  public sum(@Payload() numbers: number[]): number {
    return numbers.reduce((total, value) => total + value, 0);
  }

  /** Fire and forget */
  @EventPattern("numbers.changed")
  public onChange(@Payload() event: unknown): void {}
}`
};
