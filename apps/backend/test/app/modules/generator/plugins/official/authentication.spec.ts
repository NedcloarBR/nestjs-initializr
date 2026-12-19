import { generateProject } from "../../../../../helpers/generate-project.js";

describe("authentication module", () => {
	it("keeps sessions in Redis and protects every route by default", async () => {
		const { errors, packages, file } = await generateProject({
			modules: ["authentication", "config"],
			nestVersion: "12",
			docker: true
		});

		expect(errors).toEqual([]);
		expect(packages).toEqual(expect.arrayContaining(["@nestjs/authentication", "ioredis", "class-validator"]));
		expect(file("src/modules/auth/redis-session.store.ts")).toContain("storage.registerSource({ sessions: this })");
		expect(file("src/database/redis/redis.module.ts")).toContain("inject: [redisConfig.KEY]");
		expect(file("src/bootstrap/security.ts")).toContain("app.enableCsrfProtection();");
		expect(file("src/main.ts")).toContain("setupSecurity(app);");
		expect(file("docker-compose.yml")).toContain("redis:");
	});

	it("leaves the routes of the other modules open with @Public()", async () => {
		const { file } = await generateProject({
			modules: ["authentication", "health", "storage"],
			nestVersion: "12",
			docker: true
		});

		for (const path of [
			"src/app/app.controller.ts",
			"src/modules/health/health.controller.ts",
			"src/modules/files/files.controller.ts"
		]) {
			expect(file(path)).toContain("@Public()");
			expect(file(path)).toContain('import { Public } from "@nestjs/authentication";');
		}
		expect(file("src/modules/auth/auth.controller.ts").match(/^\s+@Public\(\)$/gm)).toHaveLength(2);
	});
});
