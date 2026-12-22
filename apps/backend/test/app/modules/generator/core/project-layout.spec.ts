import "reflect-metadata";
import { generateProject } from "../../../../helpers/generate-project.js";

describe("generated layout", () => {
	it("keeps translations and mail templates in src/assets, by kind, whatever module wrote them", async () => {
		const { errors, paths, file } = await generateProject({
			nestVersion: "12",
			packageJson: { name: "app", nodeVersion: "24", description: "" },
			modules: ["config", "i18n", "mail", "authentication", "typeorm", "necord", "necord-localization", "nestwhats"],
			moduleOptions: {
				typeorm: { database: "sqlite" },
				authentication: { sessionStore: "memory" },
				nestwhats: { platforms: ["baileys"], extensions: ["locale"] }
			}
		});

		expect(errors).toEqual([]);
		expect(paths).toEqual(
			expect.arrayContaining([
				"src/assets/i18n/en-US/service.json",
				"src/assets/i18n/en-US/whatsapp.json",
				"src/assets/i18n/en-US/discord/commands/ping.json",
				"src/assets/mail/layout.html",
				"src/assets/mail/welcome.html",
				"src/common/assets.ts"
			])
		);
		expect(paths.filter((path) => /locales\/|templates\/.*\.html$/.test(path))).toEqual([]);
		expect(file("nest-cli.json").match(/assets\/\*\*\/\*/g)).toHaveLength(1);
	});

	it("registers modules that are a single call straight in AppModule, with their options in src/config", async () => {
		const { paths, file } = await generateProject({
			modules: ["config", "cache", "http-client", "mongoose", "sequelize", "i18n"],
			docker: true,
			moduleOptions: { cache: { store: "redis" }, sequelize: { database: "sqlite" } }
		});
		const appModule = file("src/app/app.module.ts");

		for (const call of [
			"CacheModule.registerAsync(cacheOptions)",
			"HttpModule.register(",
			"MongooseModule.forRootAsync(mongooseOptions)",
			"SequelizeModule.forRootAsync(sequelizeOptions)",
			"I18nModule.forRootAsync(i18nOptions)"
		]) {
			expect(appModule).toContain(call);
		}
		expect(appModule).toContain('from "../config/cache.options"');
		expect(
			paths.filter((path) => /^src\/(modules|database)\/(cache|http|i18n|mongoose|sequelize)\//.test(path))
		).toEqual([]);
	});

	it("validates the environment with a Standard Schema library also without the toolkit", async () => {
		const { file } = await generateProject({
			nestVersion: "12",
			validator: "zod",
			packageJson: { name: "app", nodeVersion: "24", description: "" },
			modules: ["config"]
		});

		expect(file("src/config/define-config.ts")).toContain('if ("value" in result)');
	});
});
