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
		["rabbitmq", "Transport.RMQ", "RABBITMQ_URL=", "rabbitmq"]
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
