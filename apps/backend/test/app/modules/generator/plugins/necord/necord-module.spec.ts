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

	it("ships the YouTube plugin by default, baked into the read-only Lavalink image", async () => {
		const { file } = await generateProject({ modules: ["necord", "necord-lavalink"], docker: true });

		expect(file("docker/lavalink/application.yml")).toContain('dependency: "dev.lavalink.youtube:youtube-plugin:');
		expect(file("docker/lavalink/application.yml")).toContain("  youtube:\n    enabled: true");
		expect(file("docker/lavalink/Dockerfile")).toMatch(
			/^ADD --chown=lavalink:lavalink https:\/\/maven\.lavalink\.dev\/releases\/dev\/lavalink\/youtube\/youtube-plugin\/[\d.]+\/youtube-plugin-[\d.]+\.jar \/opt\/Lavalink\/plugins\/youtube-plugin-[\d.]+\.jar$/m
		);
		expect(file("src/modules/necord/commands/play/source.autocomplete.ts")).toContain("DefaultSources.youtube");
	});

	it("adds the chosen plugins, and Spotify searches fall back to SoundCloud without YouTube", async () => {
		const { file } = await generateProject({
			modules: ["necord", "necord-lavalink"],
			moduleOptions: { necord: { lavalinkPlugins: ["lavasrc", "sponsorblock"] } },
			docker: true
		});
		const yml = file("docker/lavalink/application.yml");

		expect(yml).toContain("com.github.topi314.lavasrc:lavasrc-plugin:");
		expect(yml).toContain("com.github.topi314.sponsorblock:sponsorblock-plugin:");
		expect(yml).not.toContain("youtube-plugin");
		expect(yml).toContain('- "scsearch:%QUERY%"');
		expect(file("docker/lavalink/Dockerfile").match(/^ADD /gm)).toHaveLength(2);
		expect(file("src/modules/necord/commands/play/source.autocomplete.ts")).toContain("DefaultSources.spotify");
	});

	it("adds /lyrics with LavaLyrics, bringing LavaSrc for the lyrics sources", async () => {
		const { file } = await generateProject({
			modules: ["necord", "necord-lavalink"],
			moduleOptions: { necord: { lavalinkPlugins: ["lavalyrics"] } }
		});
		const yml = file("docker/lavalink/application.yml");

		expect(yml).toContain("com.github.topi314.lavasrc:lavasrc-plugin:");
		expect(yml).toContain("    lyrics-sources:\n      lrcLib: true");
		expect(yml).toContain("  lavalyrics:\n    sources:");
		expect(file("src/modules/necord/commands/lyrics/lyrics.command.ts")).toContain("player.getCurrentLyrics(true)");
		const module = file("src/modules/necord/necord.module.ts");
		expect(module).toContain('import { LyricsCommand } from "./commands/lyrics/lyrics.command";');
		expect(module).toContain("PlayCommand, LyricsCommand, ");
		expect(file("src/modules/necord/commands/play/play.command.ts")).toContain('source ?? "soundcloud"');
	});

	it("downloads LavaDSPX from JitPack and keeps the adult source of DuncteBot off", async () => {
		const { file } = await generateProject({
			modules: ["necord", "necord-lavalink"],
			moduleOptions: { necord: { lavalinkPlugins: ["youtube", "dunctebot", "lavadspx"] } },
			docker: true
		});

		expect(file("docker/lavalink/application.yml")).toContain(
			'- dependency: "com.github.Devoxin:LavaDSPX-Plugin:0.0.5"\n      repository: "https://jitpack.io"'
		);
		expect(file("docker/lavalink/Dockerfile")).toContain(
			"https://jitpack.io/com/github/Devoxin/LavaDSPX-Plugin/0.0.5/LavaDSPX-Plugin-0.0.5.jar"
		);
		expect(file("docker/lavalink/application.yml")).toContain("pornhub: false");
		expect(file("src/modules/necord/commands/play/play.command.ts")).toContain('source ?? "youtube"');
		expect(file("src/modules/necord/necord.module.ts")).not.toContain("LyricsCommand");
	});

	it("lets the bot run with no plugin at all", async () => {
		const { file } = await generateProject({
			modules: ["necord", "necord-lavalink"],
			moduleOptions: { necord: { lavalinkPlugins: [] } },
			docker: true
		});

		expect(file("docker/lavalink/application.yml")).not.toContain("plugins:");
		expect(file("docker/lavalink/Dockerfile")).not.toContain("ADD ");
	});
});
