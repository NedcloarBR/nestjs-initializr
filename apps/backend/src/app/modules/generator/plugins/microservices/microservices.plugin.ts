import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { ENV, SERVICE_PORTS } from "../../../../constants/generated-services.js";
import { randomSecret } from "../../core/env-secrets.js";
import { RedisPlugin } from "../database/redis-plugin.js";
import {
	GRPC_DIR,
	GRPC_USAGE,
	grpcFiles,
	kafkaService,
	MICROSERVICE_TRANSPORTS,
	MICROSERVICES_USAGE,
	type MicroserviceTransport,
	microservicesOptionsTemplate,
	microservicesStep,
	mosquittoConfigTemplate,
	mosquittoService,
	natsService,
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
	description: "Message and event handlers over TCP, gRPC, Redis, RabbitMQ, NATS, Kafka or MQTT, next to the HTTP API",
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
		this.addUsage(transport === "grpc" ? GRPC_USAGE : MICROSERVICES_USAGE);
	}

	private setupTransport(transport: MicroserviceTransport): void {
		const setups: Record<MicroserviceTransport, () => void> = {
			tcp: () => this.appendEnv([`${ENV.microservicePort}=${SERVICE_PORTS.microservice}`]),
			grpc: () => this.setupGrpc(),
			redis: () => {
				this.addPkg("ioredis");
				this.setupRedis();
			},
			rabbitmq: () => this.setupRabbitmq(),
			nats: () => this.setupNats(),
			kafka: () => this.setupKafka(),
			mqtt: () => this.setupMqtt()
		};
		setups[transport]();
	}

	/** Serves the standard health service, described with the other services in src/assets/proto */
	private setupGrpc(): void {
		this.addPkg("@grpc/grpc-js");
		this.addPkg("@grpc/proto-loader");
		this.appendEnv([`${ENV.microservicePort}=${SERVICE_PORTS.grpc}`]);
		this.useAssets();
		for (const file of grpcFiles) this.createFile(file.name, file.path, file.content);
		this.setConstants({ import: "GrpcModule", from: `${GRPC_DIR}/grpc.module` });
	}

	private setupNats(): void {
		this.addPkg(this.forNestVersion({ "11": "nats", "12": "@nats-io/transport-node" }));
		const password = randomSecret("nats");
		const port = SERVICE_PORTS.nats;
		this.appendEnv([
			`${ENV.natsUrl}=nats://localhost:${port}`,
			`${ENV.natsPort}=${port}`,
			`${ENV.natsUsername}=app`,
			`${ENV.natsPassword}=${password}`
		]);
		this.addDocker({ environment: [`${ENV.natsUrl}=nats://nats:${port}`], service: natsService });
	}

	private setupKafka(): void {
		this.addPkg("kafkajs");
		const port = SERVICE_PORTS.kafka;
		this.appendEnv([`${ENV.kafkaBrokers}=localhost:${port}`, `${ENV.kafkaPort}=${port}`]);
		this.addDocker({
			environment: [`${ENV.kafkaBrokers}=kafka:${SERVICE_PORTS.kafkaInternal}`],
			service: kafkaService
		});
	}

	private setupMqtt(): void {
		this.addPkg("mqtt");
		const password = randomSecret("mqtt");
		const port = SERVICE_PORTS.mqtt;
		this.appendEnv([
			`${ENV.mqttUrl}=mqtt://localhost:${port}`,
			`${ENV.mqttPort}=${port}`,
			`${ENV.mqttUsername}=app`,
			`${ENV.mqttPassword}=${password}`
		]);
		if (!this.withDocker) return;
		this.createFile(mosquittoConfigTemplate.name, mosquittoConfigTemplate.path, mosquittoConfigTemplate.content);
		this.addDocker({ environment: [`${ENV.mqttUrl}=mqtt://mosquitto:${port}`], service: mosquittoService });
	}

	private setupRabbitmq(): void {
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
