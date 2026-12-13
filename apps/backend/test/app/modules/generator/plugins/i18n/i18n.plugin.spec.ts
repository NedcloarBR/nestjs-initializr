import "reflect-metadata";
import { I18nPlugin } from "../../../../../../src/app/modules/generator/plugins/i18n/i18n.plugin.js";
import { makeContext } from "../../../../../helpers/make-context.js";

describe("I18nPlugin", () => {
	let plugin: I18nPlugin;

	beforeEach(() => {
		plugin = new I18nPlugin();
	});

	describe("shouldActivate()", () => {
		it("returns true when i18n module is selected", () => {
			expect(plugin.shouldActivate!(makeContext({ modules: ["i18n"] }))).toBe(true);
		});

		it("returns false when i18n module is not selected", () => {
			expect(plugin.shouldActivate!(makeContext({ modules: [] }))).toBe(false);
		});
	});

	describe("generate() — base behavior", () => {
		it("creates the i18n module file", async () => {
			const ctx = makeContext({ modules: ["i18n"] });
			const result = await plugin.generate(ctx);

			const names = result.files.map((f) => f.name);
			expect(names.some((n) => n.includes("i18n") && n.endsWith(".ts"))).toBe(true);
		});

		it("creates a translation JSON file", async () => {
			const ctx = makeContext({ modules: ["i18n"] });
			const result = await plugin.generate(ctx);

			const names = result.files.map((f) => f.name);
			expect(names.some((n) => n.endsWith(".json"))).toBe(true);
		});

		it("adds nestjs-i18n as a production dependency", async () => {
			const ctx = makeContext({ modules: ["i18n"] });
			const result = await plugin.generate(ctx);

			expect(result.packages.map((p) => p.name)).toContain("nestjs-i18n");
		});

		it("registers the locales folder as a nest-cli asset", async () => {
			const ctx = makeContext({ modules: ["i18n"] });
			await plugin.generate(ctx);

			expect(ctx.state.get("nest-cli:assets")).toEqual(["modules/i18n/locales/**/*"]);
		});

		it("adds file updates for app.service.ts", async () => {
			const ctx = makeContext({ modules: ["i18n"] });
			const result = await plugin.generate(ctx);

			const updates = result.fileUpdates.filter((u) => u.fileName === "app.service.ts");
			expect(updates.length).toBeGreaterThan(0);
		});

		it("sets constants with I18nWrapperModule as import", async () => {
			const ctx = makeContext({ modules: ["i18n"] });
			const result = await plugin.generate(ctx);

			expect(result.constants?.import).toBe("I18nWrapperModule");
			expect(result.constants?.importArray).toBe("I18nWrapperModule");
		});

		it("sets constants export pointing to the i18n module", async () => {
			const ctx = makeContext({ modules: ["i18n"] });
			const result = await plugin.generate(ctx);

			expect(result.constants?.export).toContain("I18nWrapperModule");
		});

		it("sets constants importIn pointing to app.module.ts", async () => {
			const ctx = makeContext({ modules: ["i18n"] });
			const result = await plugin.generate(ctx);

			expect(result.constants?.importIn).toBe("src/app.module.ts");
		});
	});

	describe("generate() — with config module", () => {
		it("creates the i18n config when config is enabled", async () => {
			const ctx = makeContext({ modules: ["config", "i18n"] });
			const result = await plugin.generate(ctx);

			expect(result.files.map((f) => f.name)).toContain("i18n.config.ts");
		});

		it("adds more file updates when config is enabled", async () => {
			const ctxWithConfig = makeContext({ modules: ["config", "i18n"] });
			const ctxWithout = makeContext({ modules: ["i18n"] });

			const withConfigResult = await plugin.generate(ctxWithConfig);
			const withoutResult = await plugin.generate(ctxWithout);

			expect(withConfigResult.fileUpdates.length).toBeGreaterThan(withoutResult.fileUpdates.length);
		});

		it("adds .env file update when config is enabled", async () => {
			const ctx = makeContext({ modules: ["config", "i18n"] });
			const result = await plugin.generate(ctx);

			const envUpdates = result.fileUpdates.filter((u) => u.fileName === ".env");
			expect(envUpdates.length).toBeGreaterThan(0);
		});

		it("builds the options with a factory injecting the config (nestjs-i18n does not register useClass)", async () => {
			const ctx = makeContext({ modules: ["config", "i18n"] });
			const result = await plugin.generate(ctx);

			const module = result.files.find((f) => f.name === "i18n.module.ts")!.content;
			expect(module).not.toContain("useClass");
			expect(module).toContain("useFactory: (config: I18nConfig, app: AppConfig) => ({");
			expect(module).toContain("inject: [i18nConfig.KEY, appConfig.KEY]");
		});
	});

	describe("options", () => {
		const generate = (i18n: Record<string, string | string[]>, modules: ("config" | "i18n")[] = ["i18n"]) =>
			plugin.generate(makeContext({ modules, moduleOptions: { i18n } }));

		it("writes a translation per language, the fallback included", async () => {
			const { files } = await generate({ languages: ["pt-BR", "es-ES"], fallbackLanguage: "en-US" });
			expect(files.filter((f) => f.name === "service.json").map((f) => f.path.split("/").at(-1))).toEqual([
				"en-US",
				"pt-BR",
				"es-ES"
			]);
		});

		it("registers only the chosen resolvers, importing nothing else", async () => {
			const { files } = await generate({ resolvers: ["accept-language"] });
			const module = files.find((f) => f.name === "i18n.module.ts")!.content;
			expect(module).toContain("resolvers: [AcceptLanguageResolver]");
			expect(module).not.toMatch(/QueryResolver|HeaderResolver/);
		});

		it("only accepts the generated languages as fallback", async () => {
			const { files } = await generate({ languages: ["pt-BR"], fallbackLanguage: "pt-BR" }, ["config", "i18n"]);
			const config = files.find((f) => f.name === "i18n.config.ts")!.content;
			expect(config).toContain('SUPPORTED_LANGUAGES = ["pt-BR"] as const');
			expect(config).toContain('env.I18N_FALLBACK_LANGUAGE ?? "pt-BR"');
		});
	});
});
