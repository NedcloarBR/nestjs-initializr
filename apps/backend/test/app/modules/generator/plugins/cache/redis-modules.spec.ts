import "reflect-metadata";
import { generateProject } from "../../../../../helpers/generate-project.js";

describe("Redis modules", () => {
	it("keeps the cache in memory by default, with no Redis", async () => {
		const { file, packages } = await generateProject({ modules: ["cache"], docker: true });

		expect(file("src/app/app.module.ts")).toContain("CacheModule.register({ isGlobal: true, ttl: 60_000 })");
		expect(packages).not.toContain("@keyv/redis");
		expect(file("docker-compose.yml")).not.toContain("redis:");
	});

	it("shares one Redis between the cache and BullMQ", async () => {
		const { file, errors, packages } = await generateProject({
			modules: ["config", "cache", "bullmq"],
			docker: true,
			moduleOptions: { cache: { store: "redis" } }
		});
		const env = file(".env");

		expect(errors).toEqual([]);
		expect(env.match(/^REDIS_URL=/gm)).toHaveLength(1);
		expect(file("docker-compose.yml").match(/^ {2}redis:$/gm)).toHaveLength(1);
		expect(file("src/config/redis.config.ts")).toContain("url: env.REDIS_URL");
		expect(file("src/config/cache.options.ts")).toContain("createKeyv(config.url)");
		expect(file("src/app/app.module.ts")).toContain("CacheModule.registerAsync(cacheOptions)");
		expect(file("src/modules/queue/queue.module.ts")).toContain("connection: { url: config.url }");
		expect(packages).toContain("ioredis");
	});
});
