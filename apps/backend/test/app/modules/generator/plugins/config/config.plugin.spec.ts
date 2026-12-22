import "reflect-metadata";
import { ConfigPlugin } from "../../../../../../src/app/modules/generator/plugins/config/config.plugin.js";
import { generateProject } from "../../../../../helpers/generate-project.js";
import { makeContext } from "../../../../../helpers/make-context.js";

describe("ConfigPlugin", () => {
	let plugin: ConfigPlugin;

	beforeEach(() => {
		plugin = new ConfigPlugin();
	});

	describe("shouldActivate()", () => {
		it("returns true when config module is selected", () => {
			expect(plugin.shouldActivate!(makeContext({ modules: ["config"] }))).toBe(true);
		});

		it("returns false when config module is not selected", () => {
			expect(plugin.shouldActivate!(makeContext({ modules: [] }))).toBe(false);
		});
	});

	describe("generate()", () => {
		it("creates the config module files", async () => {
			const ctx = makeContext({ modules: ["config"] });
			const result = await plugin.generate(ctx);

			expect(result.files.length).toBeGreaterThan(0);
		});

		it.each(["fastify", "express"] as const)(
			"main.ts reads the port and prefix from appConfig on %s",
			async (mainType) => {
				const { file } = await generateProject({ modules: ["config"], mainType });

				expect(file("src/main.ts")).toContain("app.get<AppConfig>(appConfig.KEY)");
				expect(file("src/main.ts").toLowerCase()).toContain(mainType);
			}
		);

		it("adds @nestjs/config as production dependency", async () => {
			const ctx = makeContext({ modules: ["config"] });
			const result = await plugin.generate(ctx);

			expect(result.packages.map((p) => p.name)).toContain("@nestjs/config");
		});

		it("adds class-validator and class-transformer", async () => {
			const ctx = makeContext({ modules: ["config"] });
			const result = await plugin.generate(ctx);

			const pkgNames = result.packages.map((p) => p.name);
			expect(pkgNames).toContain("class-validator");
			expect(pkgNames).toContain("class-transformer");
		});

		it("adds a file update appending to .env", async () => {
			const ctx = makeContext({ modules: ["config"] });
			const result = await plugin.generate(ctx);

			const envUpdates = result.fileUpdates.filter((u) => u.filePath === "" && u.fileName === ".env");
			expect(envUpdates.length).toBeGreaterThan(0);
		});

		it("registers the global ConfigModule with the generated configs", async () => {
			const ctx = makeContext({ modules: ["config"] });
			const result = await plugin.generate(ctx);

			expect(result.constants?.importArray).toContain("ConfigModule.forRoot({");
			expect(result.constants?.importArray).toContain("validate: configValidate");
		});
	});
});
