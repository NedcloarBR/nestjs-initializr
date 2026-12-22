import "reflect-metadata";
import { generateProject } from "../../../../../helpers/generate-project.js";

describe("HealthPlugin", () => {
	it("creates GET /health with a memory check and terminus", async () => {
		const { file, packages, errors } = await generateProject({ modules: ["health"] });

		expect(errors).toEqual([]);
		expect(packages).toContain("@nestjs/terminus");
		expect(file("src/modules/health/health.controller.ts")).toContain('@Controller("health")');
		expect(file("src/modules/health/health.controller.ts")).toContain("checkHeap");
		expect(file("src/modules/health/health.controller.ts")).not.toContain("PrismaHealthIndicator");
		expect(file("src/app/app.module.ts")).toContain("HealthModule");
	});

	it("pings the database through the PrismaService of prisma-standalone", async () => {
		const { file } = await generateProject({ modules: ["health", "prisma-standalone"] });

		expect(file("src/modules/health/health.controller.ts")).toContain('pingCheck("database", this.prisma)');
		expect(file("src/modules/health/health.module.ts")).toContain("imports: [TerminusModule, PrismaModule]");
	});

	it("pings the database through the global client of nestjs-prisma", async () => {
		const { file } = await generateProject({ modules: ["health", "nestjs-prisma"] });

		expect(file("src/modules/health/health.controller.ts")).toContain('pingCheck("database", this.prisma.client)');
		expect(file("src/database/prisma/prisma.module.ts")).toContain("isGlobal: true");
	});

	it("checks the Discord bot and the Lavalink server", async () => {
		const { file, errors } = await generateProject({ modules: ["health", "necord", "necord-lavalink"] });
		const controller = file("src/modules/health/health.controller.ts");

		expect(errors).toEqual([]);
		expect(controller).toContain("private readonly discord: Client");
		expect(controller).toContain("this.discord.isReady()");
		expect(controller).toContain("private readonly lavalink: LavalinkManager");
		expect(controller).toContain("this.lavalink.useable");
	});

	it("checks the WhatsApp sessions with the indicator of NestWhats", async () => {
		const { file } = await generateProject({ modules: ["health", "nestwhats"] });
		const controller = file("src/modules/health/health.controller.ts");

		expect(controller).toContain('import { NestWhatsHealthIndicator } from "nestwhats";');
		expect(controller).toContain('this.whatsapp.isHealthy("whatsapp")');
		expect(controller).not.toContain("HealthIndicatorService");
	});

	it("is not rate limited", async () => {
		const { file } = await generateProject({ modules: ["health", "throttler"] });

		expect(file("src/modules/health/health.controller.ts")).toContain("@SkipThrottle()");
	});

	it("makes the Docker healthcheck wait for a healthy answer", async () => {
		const { file } = await generateProject({ modules: ["health"], docker: true });

		expect(file("docker/app/Dockerfile")).toContain("/health')");
		expect(file("docker/app/Dockerfile")).toContain("res.ok");
	});
});
