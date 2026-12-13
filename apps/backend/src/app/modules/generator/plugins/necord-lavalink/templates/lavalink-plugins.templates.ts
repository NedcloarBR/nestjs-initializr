/** Lavalink plugins, from Maven repositories; Lavalink loads every jar in its plugins folder */
export const LAVALINK_PLUGINS = [
	"youtube",
	"lavasrc",
	"lavasearch",
	"lavalyrics",
	"sponsorblock",
	"dunctebot",
	"lavadspx"
] as const;
export type LavalinkPlugin = (typeof LAVALINK_PLUGINS)[number];

const REPOSITORY = "https://maven.lavalink.dev/releases";

interface LavalinkPluginData {
	/** Where Lavalink downloads it from; the Lavalink repository when omitted */
	repository?: string;
	group: string;
	artifact: string;
	version: string;
	/** Search prefixes the plugin adds, offered by the /play command */
	sources: string[];
	/** Its block under `plugins:` of application.yml */
	config?: (plugins: readonly LavalinkPlugin[]) => string;
}

const pluginData: Record<LavalinkPlugin, LavalinkPluginData> = {
	youtube: {
		group: "dev.lavalink.youtube",
		artifact: "youtube-plugin",
		version: "1.18.2",
		sources: ["DefaultSources.youtube", 'DefaultSources["youtube music"]'],
		config: () => `
  # Replaces the YouTube source built into Lavalink, which no longer works
  youtube:
    enabled: true
    allowSearch: true
    allowDirectVideoIds: true
    allowDirectPlaylistIds: true
    # Tried in this order
    clients:
      - MUSIC
      - ANDROID_VR
      - WEB
      - WEBEMBEDDED`
	},
	lavasrc: {
		group: "com.github.topi314.lavasrc",
		artifact: "lavasrc-plugin",
		version: "4.8.3",
		sources: ["DefaultSources.spotify"],
		config: (plugins) => `
  # Spotify links and searches; the audio comes from the providers below
  lavasrc:
    providers:
${
	plugins.includes("youtube")
		? `      - 'ytsearch:"%ISRC%"'
      - "ytsearch:%QUERY%"`
		: '      - "scsearch:%QUERY%"'
}
    sources:
      spotify: true
    # Without credentials Spotify works with an anonymous token; set clientId and clientSecret for higher limits
    # spotify:
    #   clientId: ""
    #   clientSecret: ""
    #   countryCode: "US"${
			plugins.includes("lavalyrics")
				? `
    # Where LavaLyrics finds the lyrics; Spotify lyrics need the spDc cookie of an account.
    # YouTube lyrics fail on most videos ("Could not calculate range") instead of finding none
    lyrics-sources:
      lrcLib: true
      youtube: false`
				: ""
		}`
	},
	lavasearch: {
		group: "com.github.topi314.lavasearch",
		artifact: "lavasearch-plugin",
		version: "1.0.0",
		sources: []
	},
	lavalyrics: {
		group: "com.github.topi314.lavalyrics",
		artifact: "lavalyrics-plugin",
		version: "1.1.0",
		sources: [],
		config: () => `
  # Tried in this order; LavaSrc provides them (see lyrics-sources)
  lavalyrics:
    sources:
      - lrcLib`
	},
	sponsorblock: {
		group: "com.github.topi314.sponsorblock",
		artifact: "sponsorblock-plugin",
		version: "3.0.1",
		sources: []
	},
	dunctebot: {
		group: "com.dunctebot",
		artifact: "skybot-lavalink-plugin",
		version: "1.7.2",
		sources: [],
		config: () => `
  # Links of these sites play directly; "speak:some text" reads the text aloud
  dunctebot:
    ttsLanguage: "en-US"
    sources:
      getyarn: true
      clypit: true
      tts: true
      reddit: true
      ocremix: true
      tiktok: true
      mixcloud: true
      soundgasm: true
      pixeldrain: true
      pornhub: false
      # Needs an OAuth app of Tumblr, under dunctebot.tumblr
      tumblr: false`
	},
	lavadspx: {
		repository: "https://jitpack.io",
		group: "com.github.Devoxin",
		artifact: "LavaDSPX-Plugin",
		version: "0.0.5",
		sources: []
	}
};

/** LavaLyrics only finds lyrics through the sources of LavaSrc */
export function resolveLavalinkPlugins(chosen: readonly LavalinkPlugin[]): LavalinkPlugin[] {
	const needed = new Set(chosen);
	if (needed.has("lavalyrics")) needed.add("lavasrc");
	return LAVALINK_PLUGINS.filter((name) => needed.has(name));
}

const jarName = ({ artifact, version }: LavalinkPluginData) => `${artifact}-${version}.jar`;

/** `lavalink.plugins` entries: outside Docker, Lavalink downloads them itself on startup */
export function lavalinkPluginDependencies(plugins: readonly LavalinkPlugin[]): string {
	if (plugins.length === 0) return "";
	const entries = plugins.map((name) => {
		const { group, artifact, version, repository = REPOSITORY } = pluginData[name];
		return `    - dependency: "${group}:${artifact}:${version}"\n      repository: "${repository}"`;
	});
	return `  plugins:\n${entries.join("\n")}\n`;
}

export function lavalinkPluginConfigs(plugins: readonly LavalinkPlugin[]): string {
	const blocks = plugins.flatMap((name) => pluginData[name].config?.(plugins) ?? []);
	return blocks.length > 0 ? `\nplugins:${blocks.join("\n")}\n` : "";
}

/**
 * The container is read-only, so the jars come in the image: downloaded once per version and kept in Docker's
 * build cache. Lavalink finds them under the name it would download them with and skips the download
 */
export function lavalinkPluginDownloads(plugins: readonly LavalinkPlugin[]): string {
	return plugins
		.map((name) => {
			const data = pluginData[name];
			const url = `${data.repository ?? REPOSITORY}/${data.group.replaceAll(".", "/")}/${data.artifact}/${data.version}/${jarName(data)}`;
			return `ADD --chown=lavalink:lavalink ${url} /opt/Lavalink/plugins/${jarName(data)}`;
		})
		.join("\n");
}

export function lavalinkPluginSources(plugins: readonly LavalinkPlugin[]): string[] {
	return plugins.flatMap((name) => pluginData[name].sources);
}
