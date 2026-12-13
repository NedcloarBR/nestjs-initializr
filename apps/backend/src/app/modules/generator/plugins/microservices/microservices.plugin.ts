import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { ENV, SERVICE_PORTS } from "../../../../constants/generated-services.js";
import { randomSecret } from "../../core/env-secrets.js";
import { RedisPlugin } from "../database/redis-plugin.js";
import {
	MICROSERVICE_TRANSPORTS,
	MICROSERVICES_USAGE,
	type MicroserviceTransport,
	microservicesOptionsTemplate,
	microservicesStep,
	rabbitmqService
} from "./templates/index.js";

/**
 * Microservices Plugin - message and event handlers with @nestjs/microservices
 *
 * A hybrid app: the HTTP API keeps running and also listens on the chosen transport
 */
@Plugin({
	name: "microservices",
	displayName: "Microservices",
	description: "Message and event handlers over TCP, Redis or RabbitMQ, next to the HTTP API",
	priority: 400,
	options: {
		transport: {
			values: MICROSERVICE_TRANSPORTS,
			default: "tcp"
		}
	}
})
export class MicroservicesPlugin extends RedisPlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("microservices") ?? false;
	}

	protected onGenerate(): void {
		const transport = this.getOption<MicroserviceTransport>("transport");
		this.addPkg("@nestjs/microservices");
		this.setupTransport(transport);

		const options = microservicesOptionsTemplate(transport);
		this.createFile(options.name, options.path, options.content);
		this.addBootstrapStep(microservicesStep(this.mainType));
		this.addUsage(MICROSERVICES_USAGE);
	}

	private setupTransport(transport: MicroserviceTransport): void {
		if (transport === "tcp") {
			this.appendEnv([`${ENV.microservicePort}=${SERVICE_PORTS.microservice}`]);
			return;
		}
		if (transport === "redis") {
			this.addPkg("ioredis");
			this.setupRedis();
			return;
		}
		this.addPkg("amqplib");
		this.addPkg("amqp-connection-manager");
		const password = randomSecret("rabbitmq");
		const port = SERVICE_PORTS.rabbitmq;
		this.appendEnv([
			`${ENV.rabbitmqUrl}=amqp://app:${password}@localhost:${port}`,
			`${ENV.rabbitmqPort}=${port}`,
			`${ENV.rabbitmqUsername}=app`,
			`${ENV.rabbitmqPassword}=${password}`
		]);
		this.addDocker({
			environment: [
				`${ENV.rabbitmqUrl}=amqp://\${${ENV.rabbitmqUsername}}:\${${ENV.rabbitmqPassword}}@rabbitmq:${port}`
			],
			service: rabbitmqService
		});
	}
}
