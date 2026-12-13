import "reflect-metadata";
import { CorePlugin } from "../../../../../../src/app/modules/generator/plugins/core/core.plugin.js";
import { makeContext } from "../../../../../helpers/make-context.js";

describe("CorePlugin", () => {
	let plugin: CorePlugin;

	beforeEach(() => {
		plugin = new CorePlugin();
	});

	describe("shouldActivate()", () => {
		it("always returns true", () => {
			expect(plugin.shouldActivate!(makeContext())).toBe(true);
			expect(plugin.shouldActivate!(makeContext({ mainType: "express" }))).toBe(true);
		});
	});

	describe("generate()", () => {
		it("creates core app files", async () => {
			const ctx = makeContext();
			const result = await plugin.generate(ctx);

			const names = result.files.map((f) => f.name);
			expect(names).toContain("app.module.ts");
			expect(names).toContain("app.controller.ts");
			expect(names).toContain("app.service.ts");
		});

		it("creates main.ts", async () => {
			const ctx = makeContext();
			const result = await plugin.generate(ctx);

			expect(result.files.map((f) => f.name)).toContain("main.ts");
		});

		it("creates config files (tsconfig, nest-cli)", async () => {
			const ctx = makeContext();
			const result = await plugin.generate(ctx);

			const names = result.files.map((f) => f.name);
			expect(names).toContain("tsconfig.json");
			expect(names).toContain("nest-cli.json");
		});

		it("creates README.md", async () => {
			const ctx = makeContext();
			const result = await plugin.generate(ctx);

			expect(result.files.map((f) => f.name)).toContain("README.md");
		});

		it("creates .env file", async () => {
			const ctx = makeContext();
			const result = await plugin.generate(ctx);

			expect(result.files.map((f) => f.name)).toContain(".env");
		});

		it("fastify main.ts references fastify adapter", async () => {
			const ctx = makeContext({ mainType: "fastify" });
			const result = await plugin.generate(ctx);

			const main = result.files.find((f) => f.name === "main.ts")!;
			expect(main.content.toLowerCase()).toContain("fastify");
		});

		it("express main.ts references express adapter", async () => {
			const ctx = makeContext({ mainType: "express" });
			const result = await plugin.generate(ctx);

			const main = result.files.find((f) => f.name === "main.ts")!;
			expect(main.content.toLowerCase()).toContain("express");
		});

		it("node main.ts uses the NodeAdapter from @nestjs/platform-node", async () => {
			const result = await plugin.generate(makeContext({ mainType: "node", nestVersion: "12" }));

			const main = result.files.find((f) => f.name === "main.ts")!;
			expect(main.content).toContain('import { NodeAdapter, type NestNodeApplication } from "@nestjs/platform-node";');
			expect(main.content).toContain("new NodeAdapter()");
		});

		it("keeps the NestJS 11 tsconfig (commonjs + baseUrl) by default", async () => {
			const result = await plugin.generate(makeContext());

			const tsconfig = JSON.parse(result.files.find((f) => f.name === "tsconfig.json")!.content);
			expect(tsconfig.compilerOptions.module).toBe("commonjs");
			expect(tsconfig.compilerOptions.baseUrl).toBe("./src");
			expect(result.scripts).toContainEqual({ name: "start:prod", command: "node dist/main" });
		});

		it("generates a TypeScript 6 compatible tsconfig on NestJS 12 CommonJS", async () => {
			const result = await plugin.generate(makeContext({ nestVersion: "12", testRunner: "jest" }));

			const { compilerOptions } = JSON.parse(result.files.find((f) => f.name === "tsconfig.json")!.content);
			expect(compilerOptions.module).toBe("nodenext");
			expect(compilerOptions.baseUrl).toBeUndefined();
			expect(compilerOptions.paths).toEqual({ "@/*": ["./src/*"] });
			expect(compilerOptions.types).toEqual(["node", "jest"]);
			expect(result.scripts).toContainEqual({ name: "start:prod", command: "node dist/main.js" });
		});

		it("drops path aliases on NestJS 12 ESM", async () => {
			const result = await plugin.generate(
				makeContext({ nestVersion: "12", moduleFormat: "esm", testRunner: "vitest" })
			);

			const { compilerOptions } = JSON.parse(result.files.find((f) => f.name === "tsconfig.json")!.content);
			expect(compilerOptions.paths).toBeUndefined();
			expect(compilerOptions.types).toEqual(["node", "vitest/globals"]);
		});

		it("limits the NestJS 12 build to src", async () => {
			const result = await plugin.generate(makeContext({ nestVersion: "12" }));

			const build = JSON.parse(result.files.find((f) => f.name === "tsconfig.build.json")!.content);
			expect(build.include).toEqual(["src"]);
			expect(build.compilerOptions.rootDir).toBe("./src");
		});

		it("adds standard npm scripts", async () => {
			const ctx = makeContext();
			const result = await plugin.generate(ctx);

			const scriptNames = result.scripts.map((s) => s.name);
			expect(scriptNames).toContain("build");
			expect(scriptNames).toContain("start");
			expect(scriptNames).toContain("start:dev");
			expect(scriptNames).toContain("start:prod");
		});

		it("generates no packages", async () => {
			const ctx = makeContext();
			const result = await plugin.generate(ctx);

			expect(result.packages).toHaveLength(0);
		});
	});

	it("keeps the incremental build state in dist, which nest build empties", async () => {
		const result = await new CorePlugin().generate(makeContext());
		const tsconfig = JSON.parse(result.files.find((f) => f.name === "tsconfig.build.json")!.content);
		expect(tsconfig.compilerOptions.tsBuildInfoFile).toMatch(/^\.\/dist\//);
	});
});
