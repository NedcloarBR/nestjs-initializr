import "reflect-metadata";
import { generateProject } from "../../../../../helpers/generate-project.js";

describe("official modules", () => {
	it("registers the event emitter and shows how to use it in the README", async () => {
		const { file } = await generateProject({ modules: ["event-emitter"] });

		expect(file("src/app/app.module.ts")).toContain("EventEmitterModule.forRoot({ wildcard: true })");
		expect(file("README.md")).toContain("@OnEvent(");
	});

	it("registers the CQRS buses and shows a typed command in the README", async () => {
		const { file } = await generateProject({ modules: ["cqrs"] });

		expect(file("src/app/app.module.ts")).toContain("CqrsModule.forRoot()");
		expect(file("README.md")).toContain("extends Command<void>");
	});

	it.each([
		["socket.io", "@nestjs/platform-socket.io", "cors: { origin: process.env.CORS_ORIGIN }"],
		["ws", "@nestjs/platform-ws", "@WebSocketGateway({ path: WS_PATH })"]
	])("serves a gateway over %s", async (adapter, platform, gateway) => {
		const { file, packages } = await generateProject({
			modules: ["websockets"],
			moduleOptions: { websockets: { adapter } }
		});

		expect(packages).toContain(platform);
		if (adapter === "socket.io") expect(packages).toContain("socket.io");
		expect(file("src/modules/websockets/events.gateway.ts")).toContain(gateway);
		if (adapter === "ws") {
			expect(file("src/bootstrap/websockets.ts")).toContain("app.useWebSocketAdapter(new WsAdapter(app));");
			expect(file("src/main.ts")).toContain("setupWebSockets(app);");
		}
	});

	it.each([
		["tcp", "Transport.TCP", "MICROSERVICE_PORT=3001", undefined],
		["redis", "Transport.REDIS", "REDIS_URL=", "redis"],
		["rabbitmq", "Transport.RMQ", "RABBITMQ_URL=", "rabbitmq"],
		["grpc", "Transport.GRPC", "MICROSERVICE_PORT=50051", undefined],
		["nats", "Transport.NATS", "NATS_URL=", "nats"],
		["kafka", "Transport.KAFKA", "KAFKA_BROKERS=", "kafka"],
		["mqtt", "Transport.MQTT", "MQTT_URL=", "mosquitto"]
	])("runs a hybrid app over %s", async (transport, enumValue, env, service) => {
		const { file } = await generateProject({
			modules: ["microservices"],
			docker: true,
			moduleOptions: { microservices: { transport } }
		});
		const main = file("src/main.ts");

		expect(file("src/config/microservices.options.ts")).toContain(enumValue);
		expect(main.indexOf("await app.startAllMicroservices();")).toBeLessThan(main.indexOf("await app.listen("));
		expect(file(".env")).toContain(env);
		if (service) expect(file("docker-compose.yml")).toMatch(new RegExp(`^ {2}${service}:$`, "m"));
	});

	it("serves the standard gRPC health service from a proto in the assets", async () => {
		const { file, packages } = await generateProject({
			modules: ["microservices"],
			moduleOptions: { microservices: { transport: "grpc" } }
		});

		expect(packages).toEqual(expect.arrayContaining(["@grpc/grpc-js", "@grpc/proto-loader"]));
		expect(file("src/assets/proto/health.proto")).toContain("package grpc.health.v1;");
		expect(file("src/modules/grpc/grpc-health.controller.ts")).toContain('@GrpcMethod("Health", "Check")');
		expect(file("src/config/microservices.options.ts")).toContain('import { ASSETS_DIR } from "@/common/assets";');
		expect(file("src/app/app.module.ts")).toContain("GrpcModule");
		expect(file("nest-cli.json")).toContain("assets/**/*");
	});

	it.each([
		["11", "nats"],
		["12", "@nats-io/transport-node"]
	])("connects to NATS with the client of NestJS %s", async (nestVersion, client) => {
		const { packages } = await generateProject({
			nestVersion: nestVersion as "11" | "12",
			modules: ["microservices"],
			moduleOptions: { microservices: { transport: "nats" } }
		});

		expect(packages).toContain(client);
	});

	it("keeps Kafka read-only, with tmpfs where its image writes when it starts", async () => {
		const { file } = await generateProject({
			modules: ["microservices"],
			docker: true,
			moduleOptions: { microservices: { transport: "kafka" } }
		});
		const kafka = file("docker-compose.yml").split("  kafka:\n    image:")[1];

		expect(kafka).toContain("read_only: true");
		expect(kafka).toContain("- /opt/kafka/config:uid=1000,gid=1000");
		expect(kafka).toContain("- /opt/kafka/logs:uid=1000,gid=1000");
	});

	it("writes the password file of Mosquitto when it starts, from .env", async () => {
		const { file } = await generateProject({
			modules: ["microservices"],
			docker: true,
			moduleOptions: { microservices: { transport: "mqtt" } }
		});

		expect(file("docker/mosquitto/mosquitto.conf")).toContain("allow_anonymous false");
		expect(file("docker-compose.yml")).toContain('mosquitto_passwd -c -b /mosquitto/data/passwd "$$MQTT_USERNAME"');
		expect(file(".env")).toContain("MQTT_PASSWORD={{secret:mqtt}}");
	});

	it.each([
		["nats", "NatsOptions", "Transport.NATS"],
		["kafka", "KafkaOptions", "Transport.KAFKA"],
		["mqtt", "MqttOptions", "Transport.MQTT"]
	])("pings the %s broker in the health check", async (transport, type, enumValue) => {
		const { file } = await generateProject({
			modules: ["microservices", "health"],
			moduleOptions: { microservices: { transport }, health: { indicators: ["dependencies"] } }
		});

		expect(file("src/modules/health/health.controller.ts")).toContain(
			`this.microservice.pingCheck<${type}>("${transport}", { ...microserviceOptions(), transport: ${enumValue} })`
		);
	});

	it("serves the public folder outside the API prefix, also inside the image", async () => {
		const { file, packages } = await generateProject({
			modules: ["serve-static", "config"],
			mainType: "fastify",
			docker: true
		});

		expect(packages).toContain("@fastify/static");
		expect(file("public/index.html")).toContain("<!doctype html>");
		const module = file("src/modules/static/static.module.ts");
		// The Fastify loader ignores `exclude`: a route of its own keeps unknown API paths on 404
		expect(module).not.toContain("exclude");
		// biome-ignore lint/suspicious/noTemplateCurlyInString: generated code
		expect(module).toContain("fastify.all(`/${this.config.prefix}/*`");
		expect(module).toContain("serveStaticOptions: { fallthrough: true }");
		expect(file("docker/app/Dockerfile")).toContain("public");
	});

	it("connects to Elasticsearch and checks it in the health check", async () => {
		const { file } = await generateProject({ modules: ["elasticsearch", "health"], docker: true });

		expect(file(".env")).toMatch(/^ELASTICSEARCH_URL=http:\/\/elastic:.+@localhost:9200$/m);
		expect(file("docker-compose.yml")).toMatch(/^ {2}elasticsearch:$/m);
		expect(file("src/modules/health/health.controller.ts")).toContain("this.elasticsearch.ping()");
	});
});
