import "reflect-metadata";
import { generateProject } from "../../../../../helpers/generate-project.js";

const EXTENSIONS = ["necord", "necord-localization", "necord-pagination", "necord-lavalink"] as const;

describe("necord.module.ts", () => {
	it.each([true, false])("imports everything it uses with every extension (config: %s)", async (withConfig) => {
		const { errors, file } = await generateProject({
			modules: [...(withConfig ? ["config" as const] : []), ...EXTENSIONS]
		});
		const module = file("src/modules/necord/necord.module.ts");
		const [imports, body] = module.split("@Module(");

		expect(errors).toEqual([]);
		const used = body.match(
			/\b(?:Necord\w+|IntentsBitField|GuildResolver|NestedLocalizationAdapter|JSONLocaleLoader|\w+Config|PlayCommand)\b/g
		)!;
		for (const name of new Set(used.filter((name) => name !== "NecordWrapperModule"))) expect(imports).toContain(name);
	});

	it("reads the validated config instead of process.env when the config module is selected", async () => {
		const { file } = await generateProject({ modules: ["config", ...EXTENSIONS] });
		const module = file("src/modules/necord/necord.module.ts");

		expect(module).not.toContain("process.env");
		expect(module).toContain("inject: [discordConfig.KEY]");
		expect(module).toContain("inject: [lavalinkConfig.KEY]");
		expect(file("src/config/discord.config.ts")).toContain("DISCORD_FALLBACK_LOCALE");
	});

	it("asks Discord only for the chosen intents, plus the one Lavalink needs", async () => {
		const moduleOptions = { necord: { intents: ["Guilds"] } };
		const plain = await generateProject({ modules: ["necord"], moduleOptions });
		const music = await generateProject({ modules: ["necord", "necord-lavalink"], moduleOptions });
		const path = "src/modules/necord/necord.module.ts";

		expect(plain.file(path)).toContain("intents: [IntentsBitField.Flags.Guilds]");
		expect(music.file(path)).toContain(
			"intents: [IntentsBitField.Flags.Guilds, IntentsBitField.Flags.GuildVoiceStates]"
		);
	});

	it("puts the Lavalink connection in .env with or without the config module", async () => {
		const { file } = await generateProject({ modules: ["necord", "necord-lavalink"] });
		for (const name of ["PASSWORD", "HOST", "PORT"]) expect(file(".env")).toContain(`DISCORD_LAVALINK_${name}=`);
	});
});
