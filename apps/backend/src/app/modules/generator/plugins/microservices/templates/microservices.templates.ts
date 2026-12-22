import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { ENV, SERVICE_PORTS } from "../../../../../constants/generated-services.js";
import { type MainType, PLATFORM_ADAPTERS } from "../../../../../constants/platforms.js";
import { BOOTSTRAP_ORDER, type BootstrapStep } from "../../../core/bootstrap-steps.js";
import {
	COMPOSE_HARDENING,
	COMPOSE_LOGGING,
	type ComposeService,
	DOCKER_DIR
} from "../../../core/docker-contributions.js";
import { ASSETS_DIR } from "../../../core/project-layout.js";
import type { UsageNote } from "../../../core/usage-notes.js";
import type { MetadataDTO } from "../../../dtos/metadata.dto.js";

export const MICROSERVICE_TRANSPORTS = ["tcp", "grpc", "redis", "rabbitmq", "nats", "kafka", "mqtt"] as const;
export type MicroserviceTransport = (typeof MICROSERVICE_TRANSPORTS)[number];

/** Transports with a broker of their own, which the health check pings */
export const BROKER_TRANSPORTS = ["rabbitmq", "nats", "kafka", "mqtt"] as const;
export type BrokerTransport = (typeof BROKER_TRANSPORTS)[number];

const isBrokerTransport = (transport: unknown): transport is BrokerTransport =>
	BROKER_TRANSPORTS.includes(transport as BrokerTransport);

/** The broker the project talks to, for its health check */
export function brokerOf({ modules = [], moduleOptions }: MetadataDTO): BrokerTransport | undefined {
	const transport = moduleOptions?.microservices?.transport;
	return modules.includes("microservices") && isBrokerTransport(transport) ? transport : undefined;
}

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

/** Without JetStream it keeps nothing on disk; the monitoring port stays inside the container */
export const natsService: ComposeService = {
	name: "nats",
	definition: `
    image: nats:2.15.4-alpine
    restart: unless-stopped
    read_only: true
${COMPOSE_HARDENING}
    command:
      - --user=\${${ENV.natsUsername}:-app}
      - --pass=\${${ENV.natsPassword}:?set ${ENV.natsPassword} in .env}
      - --http_port=${SERVICE_PORTS.natsMonitor}
    ports:
      - "127.0.0.1:\${${ENV.natsPort}:-${SERVICE_PORTS.nats}}:${SERVICE_PORTS.nats}"
    healthcheck:
      test: ["CMD", "wget", "-q", "--spider", "http://localhost:${SERVICE_PORTS.natsMonitor}/healthz"]
      interval: 10s
      timeout: 5s
      retries: 5
    mem_limit: 256m
    pids_limit: 100
${COMPOSE_LOGGING}`
};

/**
 * One node in KRaft mode, with two listeners: the other containers reach it by its service name, the host as
 * localhost. The image writes its configuration and the logs of the JVM when it starts, so those folders are tmpfs
 */
export const kafkaService: ComposeService = {
	name: "kafka",
	volumes: ["kafka-data"],
	definition: `
    image: apache/kafka:4.4.0
    restart: unless-stopped
${COMPOSE_HARDENING}
    read_only: true
    ports:
      - "127.0.0.1:\${${ENV.kafkaPort}:-${SERVICE_PORTS.kafka}}:${SERVICE_PORTS.kafka}"
    environment:
      KAFKA_NODE_ID: 1
      KAFKA_PROCESS_ROLES: broker,controller
      KAFKA_LISTENERS: INTERNAL://:${SERVICE_PORTS.kafkaInternal},EXTERNAL://:${SERVICE_PORTS.kafka},CONTROLLER://:${SERVICE_PORTS.kafkaController}
      KAFKA_ADVERTISED_LISTENERS: INTERNAL://kafka:${SERVICE_PORTS.kafkaInternal},EXTERNAL://localhost:\${${ENV.kafkaPort}:-${SERVICE_PORTS.kafka}}
      KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: INTERNAL:PLAINTEXT,EXTERNAL:PLAINTEXT,CONTROLLER:PLAINTEXT
      KAFKA_INTER_BROKER_LISTENER_NAME: INTERNAL
      KAFKA_CONTROLLER_LISTENER_NAMES: CONTROLLER
      KAFKA_CONTROLLER_QUORUM_VOTERS: 1@localhost:${SERVICE_PORTS.kafkaController}
      KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: 1
      KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR: 1
      KAFKA_TRANSACTION_STATE_LOG_MIN_ISR: 1
      KAFKA_LOG_DIRS: /var/lib/kafka/data
    volumes:
      - kafka-data:/var/lib/kafka/data
    tmpfs:
      - /tmp
      - /opt/kafka/config:uid=1000,gid=1000
      - /opt/kafka/logs:uid=1000,gid=1000
    healthcheck:
      test: ["CMD-SHELL", "/opt/kafka/bin/kafka-broker-api-versions.sh --bootstrap-server localhost:${SERVICE_PORTS.kafka} > /dev/null"]
      interval: 10s
      timeout: 10s
      start_period: 30s
      retries: 5
    mem_limit: 1g
    pids_limit: 300
${COMPOSE_LOGGING}`
};

const MOSQUITTO_DIR = `${DOCKER_DIR}/mosquitto`;

/** Users need a password: the file of hashed passwords is written from .env every time the broker starts */
export const mosquittoConfigTemplate: GeneratedFile = {
	name: "mosquitto.conf",
	path: MOSQUITTO_DIR,
	content: `
listener ${SERVICE_PORTS.mqtt}
allow_anonymous false
password_file /mosquitto/data/passwd
persistence true
persistence_location /mosquitto/data/
log_dest stdout
`.trim()
};

export const mosquittoService: ComposeService = {
	name: "mosquitto",
	volumes: ["mosquitto-data"],
	definition: `
    image: eclipse-mosquitto:2.1.4-alpine
    restart: unless-stopped
    user: "1883:1883"
    read_only: true
${COMPOSE_HARDENING}
    entrypoint:
      - sh
      - -c
      - mosquitto_passwd -c -b /mosquitto/data/passwd "$$${ENV.mqttUsername}" "$$${ENV.mqttPassword}" && exec mosquitto -c /mosquitto/config/mosquitto.conf
    ports:
      - "127.0.0.1:\${${ENV.mqttPort}:-${SERVICE_PORTS.mqtt}}:${SERVICE_PORTS.mqtt}"
    environment:
      ${ENV.mqttUsername}: \${${ENV.mqttUsername}:-app}
      ${ENV.mqttPassword}: \${${ENV.mqttPassword}:?set ${ENV.mqttPassword} in .env}
    volumes:
      - ./${MOSQUITTO_DIR}/mosquitto.conf:/mosquitto/config/mosquitto.conf:ro
      - mosquitto-data:/mosquitto/data
    healthcheck:
      test: ["CMD-SHELL", "mosquitto_sub -h localhost -u \\"$$${ENV.mqttUsername}\\" -P \\"$$${ENV.mqttPassword}\\" -t '$$SYS/broker/uptime' -C 1 -W 5 > /dev/null"]
      interval: 10s
      timeout: 10s
      retries: 5
    mem_limit: 128m
    pids_limit: 100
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
      queue: QUEUE,
      // Survives a restart of the broker, with the messages still waiting in it
      queueOptions: { durable: true }
    }
  };`,
	nats: `return {
    transport: Transport.NATS,
    options: {
      servers: [process.env.${ENV.natsUrl} ?? "nats://localhost:${SERVICE_PORTS.nats}"],
      user: process.env.${ENV.natsUsername},
      pass: process.env.${ENV.natsPassword},
      queue: QUEUE
    }
  };`,
	kafka: `return {
    transport: Transport.KAFKA,
    options: {
      client: { clientId: CLIENT_ID, brokers: (process.env.${ENV.kafkaBrokers} ?? "localhost:${SERVICE_PORTS.kafka}").split(",") },
      consumer: { groupId: CLIENT_ID }
    }
  };`,
	mqtt: `return {
    transport: Transport.MQTT,
    options: {
      url: process.env.${ENV.mqttUrl} ?? "mqtt://localhost:${SERVICE_PORTS.mqtt}",
      username: process.env.${ENV.mqttUsername},
      password: process.env.${ENV.mqttPassword}
    }
  };`,
	grpc: `return {
    transport: Transport.GRPC,
    options: {
      url: \`0.0.0.0:\${Number(process.env.${ENV.microservicePort} ?? ${SERVICE_PORTS.grpc})}\`,
      package: GRPC_PACKAGES,
      protoPath: GRPC_PROTOS.map((file) => path.join(ASSETS_DIR, "proto", file))
    }
  };`
};

export const transportTypes: Record<MicroserviceTransport, string> = {
	tcp: "TcpOptions",
	grpc: "GrpcOptions",
	redis: "RedisOptions",
	rabbitmq: "RmqOptions",
	nats: "NatsOptions",
	kafka: "KafkaOptions",
	mqtt: "MqttOptions"
};

export const transportEnums: Record<MicroserviceTransport, string> = {
	tcp: "TCP",
	grpc: "GRPC",
	redis: "REDIS",
	rabbitmq: "RMQ",
	nats: "NATS",
	kafka: "KAFKA",
	mqtt: "MQTT"
};

/** Constants the options of each transport read, above them in the file */
const transportConstants: Partial<Record<MicroserviceTransport, string>> = {
	rabbitmq: `
/** Queue the handlers consume; every instance of the app shares it */
const QUEUE = "app";
`,
	nats: `
/** Queue group: each message goes to one instance of the app */
const QUEUE = "app";
`,
	kafka: `
/** Client id and consumer group: the instances of the app share the partitions of a topic */
const CLIENT_ID = "app";
`,
	grpc: `
/** Packages and files (in src/assets/proto) of the services this app serves; add yours next to the health one */
const GRPC_PACKAGES = ["grpc.health.v1"];
const GRPC_PROTOS = ["health.proto"];
`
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
${transport === "grpc" ? 'import path from "node:path";\n' : ""}import { type ${transportTypes[transport]}, Transport } from "@nestjs/microservices";
${transport === "grpc" ? 'import { ASSETS_DIR } from "@/common/assets";\n' : ""}${transportConstants[transport] ?? ""}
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

export const GRPC_DIR = "src/modules/grpc";

/** The standard health service of gRPC (grpc.health.v1), which load balancers and Kubernetes probes call */
const grpcHealthProto: GeneratedFile = {
	name: "health.proto",
	path: `${ASSETS_DIR}/proto`,
	content: `
syntax = "proto3";

package grpc.health.v1;

message HealthCheckRequest {
  string service = 1;
}

message HealthCheckResponse {
  enum ServingStatus {
    UNKNOWN = 0;
    SERVING = 1;
    NOT_SERVING = 2;
    SERVICE_UNKNOWN = 3;
  }
  ServingStatus status = 1;
}

service Health {
  rpc Check(HealthCheckRequest) returns (HealthCheckResponse);
  rpc Watch(HealthCheckRequest) returns (stream HealthCheckResponse);
}
`.trim()
};

const grpcConstants: GeneratedFile = {
	name: "grpc.constants.ts",
	path: GRPC_DIR,
	content: `
/** grpc.health.v1.HealthCheckResponse.ServingStatus */
export enum ServingStatus {
  UNKNOWN = 0,
  SERVING = 1,
  NOT_SERVING = 2,
  SERVICE_UNKNOWN = 3
}
`.trim()
};

const grpcHealthController: GeneratedFile = {
	name: "grpc-health.controller.ts",
	path: GRPC_DIR,
	content: `
import { Controller } from "@nestjs/common";
import { GrpcMethod } from "@nestjs/microservices";
import { ServingStatus } from "./grpc.constants";

interface HealthCheckRequest {
  service: string;
}

interface HealthCheckResponse {
  status: ServingStatus;
}

/** Answers while the app runs: the HTTP route /health is the one that checks the services it depends on */
@Controller()
export class GrpcHealthController {
  @GrpcMethod("Health", "Check")
  public check(_request: HealthCheckRequest): HealthCheckResponse {
    return { status: ServingStatus.SERVING };
  }
}
`.trim()
};

const grpcModule: GeneratedFile = {
	name: "grpc.module.ts",
	path: GRPC_DIR,
	content: `
import { Module } from "@nestjs/common";
import { GrpcHealthController } from "./grpc-health.controller";

@Module({
  controllers: [GrpcHealthController]
})
export class GrpcModule {}
`.trim()
};

const grpcIndex: GeneratedFile = {
	name: "index.ts",
	path: GRPC_DIR,
	content: `
export * from "./grpc.constants";
export * from "./grpc.module";
`.trim()
};

export const grpcFiles: GeneratedFile[] = [grpcHealthProto, grpcConstants, grpcHealthController, grpcModule, grpcIndex];

export const GRPC_USAGE: UsageNote = {
	title: "gRPC",
	text: "Services are described in `src/assets/proto`: add a `.proto` file and its package to `GRPC_PACKAGES` and `GRPC_PROTOS` in `src/config/microservices.options.ts`, then answer each method with `@GrpcMethod()`. The standard health service (`grpc.health.v1.Health/Check`) already answers.",
	code: `
import { Controller } from "@nestjs/common";
import { GrpcMethod } from "@nestjs/microservices";

interface SumRequest {
  numbers: number[];
}

@Controller()
export class NumbersController {
  /** service Numbers { rpc Sum (SumRequest) returns (SumReply); } in src/assets/proto/numbers.proto */
  @GrpcMethod("Numbers", "Sum")
  public sum({ numbers }: SumRequest): { total: number } {
    return { total: numbers.reduce((total, value) => total + value, 0) };
  }
}`
};
