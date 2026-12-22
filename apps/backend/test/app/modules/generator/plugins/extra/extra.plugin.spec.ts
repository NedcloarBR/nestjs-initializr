import "reflect-metadata";
import { ExtraPlugin } from "../../../../../../src/app/modules/generator/plugins/extra/extra.plugin.js";
import { generateProject } from "../../../../../helpers/generate-project.js";
import { makeContext } from "../../../../../helpers/make-context.js";

describe("ExtraPlugin", () => {
	let plugin: ExtraPlugin;

	beforeEach(() => {
		plugin = new ExtraPlugin();
	});

	describe("shouldActivate()", () => {
		it("returns true when at least one extra is selected", () => {
			expect(plugin.shouldActivate!(makeContext({ extras: ["cors"] }))).toBe(true);
		});

		it("returns false when extras list is empty", () => {
			expect(plugin.shouldActivate!(makeContext({ extras: [] }))).toBe(false);
		});

		it("returns false when extras is not set", () => {
			expect(plugin.shouldActivate!(makeContext())).toBe(false);
		});
	});

	describe("helmet", () => {
		it("adds @fastify/helmet for fastify", async () => {
			const ctx = makeContext({ extras: ["helmet"], mainType: "fastify" });
			const result = await plugin.generate(ctx);

			expect(result.packages.map((p) => p.name)).toContain("@fastify/helmet");
		});

		it("adds helmet for express", async () => {
			const ctx = makeContext({ extras: ["helmet"], mainType: "express" });
			const result = await plugin.generate(ctx);

			expect(result.packages.map((p) => p.name)).toContain("helmet");
		});

		it("writes its setup into src/bootstrap, called from main.ts", async () => {
			const { file } = await generateProject({ extras: ["helmet"] });

			expect(file("src/bootstrap/security.ts")).toContain("helmet");
			expect(file("src/main.ts")).toContain("await setupSecurity(app);");
		});
	});

	describe("compression", () => {
		it("adds @fastify/compress for fastify", async () => {
			const ctx = makeContext({ extras: ["compression"], mainType: "fastify" });
			const result = await plugin.generate(ctx);

			expect(result.packages.map((p) => p.name)).toContain("@fastify/compress");
		});

		it("adds compression for express", async () => {
			const ctx = makeContext({ extras: ["compression"], mainType: "express" });
			const result = await plugin.generate(ctx);

			expect(result.packages.map((p) => p.name)).toContain("compression");
		});

		it("writes its setup into src/bootstrap, called from main.ts", async () => {
			const { file } = await generateProject({ extras: ["compression"] });

			expect(file("src/bootstrap/compression.ts")).toContain("compression");
			expect(file("src/main.ts")).toContain("await setupCompression(app);");
		});
	});

	describe("validation", () => {
		it("adds class-validator and class-transformer packages", async () => {
			const ctx = makeContext({ extras: ["validation"] });
			const result = await plugin.generate(ctx);

			const pkgNames = result.packages.map((p) => p.name);
			expect(pkgNames).toContain("class-validator");
			expect(pkgNames).toContain("class-transformer");
		});

		it("writes its setup into src/bootstrap, called from main.ts", async () => {
			const { file } = await generateProject({ extras: ["validation"] });

			expect(file("src/bootstrap/validation.ts")).toContain("app.useGlobalPipes(");
			expect(file("src/main.ts")).toContain("setupValidation(app);");
		});
	});

	describe("cors", () => {
		it("writes its setup into src/bootstrap, called from main.ts", async () => {
			const { file } = await generateProject({ extras: ["cors"] });

			expect(file("src/bootstrap/security.ts")).toContain("app.enableCors(");
			expect(file("src/main.ts")).toContain("setupSecurity(app);");
		});

		it("does not add any packages", async () => {
			const ctx = makeContext({ extras: ["cors"] });
			const result = await plugin.generate(ctx);

			expect(result.packages).toHaveLength(0);
		});
	});

	describe("graceful shutdown", () => {
		it("enables the shutdown hooks in main.ts when chosen", async () => {
			const { file } = await generateProject({ extras: ["graceful-shutdown"], mainType: "express" });

			expect(file("src/bootstrap/graceful-shutdown.ts")).toContain("app.enableShutdownHooks();");
			expect(file("src/bootstrap/graceful-shutdown.ts")).toContain("NestExpressApplication");
			expect(file("src/main.ts")).toContain("gracefulShutdown(app);");
		});

		it("is not written by default", async () => {
			const { paths, file } = await generateProject({});

			expect(paths).not.toContain("src/bootstrap/graceful-shutdown.ts");
			expect(file("src/main.ts")).not.toContain("gracefulShutdown");
		});
	});

	describe("multiple extras together", () => {
		it("handles all extras selected at once", async () => {
			const ctx = makeContext({ extras: ["cors", "helmet", "compression", "validation"] });
			const result = await plugin.generate(ctx);

			const pkgNames = result.packages.map((p) => p.name);
			expect(pkgNames).toContain("@fastify/helmet");
			expect(pkgNames).toContain("@fastify/compress");
			expect(pkgNames).toContain("class-validator");
		});
	});
});
