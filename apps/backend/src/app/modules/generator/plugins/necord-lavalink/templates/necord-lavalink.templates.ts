import type { ConfigNamespace } from "../../../core/config-namespaces.js";
import {
	COMPOSE_HARDENING,
	COMPOSE_LOGGING,
	type ComposeService,
	DOCKER_DIR
} from "../../../core/docker-contributions.js";
import {
	type LavalinkPlugin,
	lavalinkPluginConfigs,
	lavalinkPluginDependencies,
	lavalinkPluginDownloads,
	lavalinkPluginSources
} from "./lavalink-plugins.templates.js";

/**
 * Necord Lavalink templates - Music player integration for Discord bots
 */

export const lavalinkListenersTemplate = {
	name: "lavalink-listeners.service.ts",
	path: "src/modules/necord",
	content: `
import { Injectable, Logger } from "@nestjs/common";
import { Context } from "necord";
import { OnLavalinkManager, OnNodeManager, LavalinkManagerContextOf, NodeManagerContextOf } from "@necord/lavalink";

@Injectable()
export class LavalinkListenersService {
  private readonly logger = new Logger(LavalinkListenersService.name);

  @OnNodeManager("connect")
  public onConnect(@Context() [node]: NodeManagerContextOf<"connect">) {
    this.logger.log(\`Node: \${node.options.id} Connected\`);
  }

  @OnLavalinkManager("playerCreate")
  public onPlayerCreate(@Context() [player]: LavalinkManagerContextOf<"playerCreate">) {
    this.logger.log(\`Player created at \${player.guildId}\`);
  }
}
`.trim()
};

export const playCommandTemplate = (plugins: readonly LavalinkPlugin[]) => ({
	name: "play.command.ts",
	path: "src/modules/necord/commands/play",
	content: `
import { Injectable, UseInterceptors } from "@nestjs/common";
import { NecordLavalinkService } from "@necord/lavalink";
import { LavalinkManager } from "lavalink-client";
import { Context, Options, SlashCommand, SlashCommandContext } from "necord";
import { QueryDto } from "./query.dto";
import { SourceAutocompleteInterceptor } from "./source.autocomplete";

@Injectable()
export class PlayCommand {
  public constructor(
    private readonly lavalinkManager: LavalinkManager,
    private readonly lavalinkService: NecordLavalinkService
  ) {}

  @UseInterceptors(SourceAutocompleteInterceptor)
  @SlashCommand({
    name: "play",
    description: "Play a track"
  })
  public async onPlay(
    @Context() [interaction]: SlashCommandContext,
    @Options() { query, source }: QueryDto
  ) {
    const player = this.lavalinkManager.getPlayer(interaction.guild.id) ??
      this.lavalinkManager.createPlayer({
        ...this.lavalinkService.extractInfoForPlayer(interaction),
        selfDeaf: true,
        selfMute: false,
        volume: 100
      });

    await player.connect();
    const res = await player.search(
      {
        query,
        source: source ?? "${plugins.includes("youtube") ? "youtube" : "soundcloud"}"
      },
      interaction.user.id
    );

    await player.queue.add(res.tracks[0]);
    if (!player.playing) await player.play();

    return interaction.reply({
      content: \`Now playing \${res.tracks[0].info.title}\`
    });
  }
}
`.trim()
});

export const lyricsCommandTemplate = {
	name: "lyrics.command.ts",
	path: "src/modules/necord/commands/lyrics",
	content: `
import { Injectable } from "@nestjs/common";
import { LavalinkManager } from "lavalink-client";
import { Context, SlashCommand, type SlashCommandContext } from "necord";

/** Discord rejects messages longer than this */
const MESSAGE_LIMIT = 2000;

@Injectable()
export class LyricsCommand {
  public constructor(private readonly lavalinkManager: LavalinkManager) {}

  @SlashCommand({
    name: "lyrics",
    description: "Show the lyrics of the current track"
  })
  public async onLyrics(@Context() [interaction]: SlashCommandContext) {
    const player = interaction.guildId ? this.lavalinkManager.getPlayer(interaction.guildId) : undefined;
    if (!player?.queue.current) return interaction.reply({ content: "Nothing is playing.", ephemeral: true });

    await interaction.deferReply();
    // true: ask the providers of application.yml, not the source of the track, which may have no lyrics API
    const lyrics = await player.getCurrentLyrics(true).catch(() => null);
    const text = lyrics?.text ?? lyrics?.lines.map((line) => line.line).join("\\n");
    if (!text) return interaction.editReply(\`No lyrics found for \${player.queue.current.info.title}.\`);

    const title = \`**\${player.queue.current.info.title}**\\n\`;
    const body = text.length + title.length > MESSAGE_LIMIT ? \`\${text.slice(0, MESSAGE_LIMIT - title.length - 1)}…\` : text;
    return interaction.editReply(title + body);
  }
}
`.trim()
};

export const queryDtoTemplate = {
	name: "query.dto.ts",
	path: "src/modules/necord/commands/play",
	content: `
import { SearchPlatform } from "lavalink-client";
import { StringOption } from "necord";

export class QueryDto {
  @StringOption({
    name: "query",
    description: "<name | url> of the requested track",
    required: true
  })
  public readonly query!: string;

  @StringOption({
    name: "source",
    description: "Source of the track",
    autocomplete: true,
    required: false
  })
  public readonly source?: SearchPlatform;
}
`.trim()
};

export const sourceAutocompleteTemplate = (plugins: readonly LavalinkPlugin[]) => ({
	name: "source.autocomplete.ts",
	path: "src/modules/necord/commands/play",
	content: `
import { Injectable } from "@nestjs/common";
import { DefaultSources } from "lavalink-client";
import { AutocompleteInterceptor } from "necord";

@Injectable()
export class SourceAutocompleteInterceptor extends AutocompleteInterceptor {
  // Typed from the base class: a CommonJS project would otherwise see discord.js' CJS typings while necord
  // (ESM) sees the ESM ones, and TypeScript treats the two AutocompleteInteraction types as different
  public async transformOptions(
    interaction: Parameters<AutocompleteInterceptor["transformOptions"]>[0]
  ): Promise<void> {
    const focused = interaction.options.getFocused(true);
    let choices: string[] = [];

    if (focused.name === "source") {
      choices = [${["DefaultSources.soundcloud", ...lavalinkPluginSources(plugins)].join(", ")}];
    }

    await interaction.respond(
      choices
        .filter((choice) => choice.startsWith(focused.value.toString()))
        .map((choice) => ({ name: choice, value: choice }))
    );
  }
}
`.trim()
});

export const lavalinkDockerfileTemplate = (plugins: readonly LavalinkPlugin[]) => ({
	name: "Dockerfile",
	path: `${DOCKER_DIR}/lavalink`,
	content: `
ARG LAVALINK_VERSION=4.3.0

FROM ghcr.io/lavalink-devs/lavalink:\${LAVALINK_VERSION}-alpine

COPY application.yml /opt/Lavalink/application.yml
# Jars of your own go in docker/lavalink/plugins
COPY plugins/ /opt/Lavalink/plugins/
${lavalinkPluginDownloads(plugins)}

USER lavalink

HEALTHCHECK --interval=10s --timeout=5s --start-period=60s --retries=5 \\
  CMD wget -qO- --header "Authorization: $LAVALINK_SERVER_PASSWORD" http://127.0.0.1:2333/version || exit 1
`
		.trim()
		.replace(/\n{3,}/g, "\n\n")
});

/** Hardened like the databases. Lavalink runs native audio libraries from /tmp, hence "exec" */
export const lavalinkService: ComposeService = {
	name: "lavalink",
	definition: `
    build: ./${DOCKER_DIR}/lavalink
    restart: unless-stopped
    read_only: true
${COMPOSE_HARDENING}
    ports:
      - "127.0.0.1:\${DISCORD_LAVALINK_PORT:-2333}:2333"
    environment:
      _JAVA_OPTIONS: -Xmx1G
      LAVALINK_SERVER_PASSWORD: \${DISCORD_LAVALINK_PASSWORD:?set DISCORD_LAVALINK_PASSWORD in .env}
    tmpfs:
      - /tmp:exec
    mem_limit: 2g
    pids_limit: 200
${COMPOSE_LOGGING}`
};

export const lavalinkApplicationYmlTemplate = (plugins: readonly LavalinkPlugin[]) => ({
	name: "application.yml",
	path: `${DOCKER_DIR}/lavalink`,
	content: `
server:
  port: 2333
  address: 0.0.0.0
  http2:
    enabled: false

lavalink:
${lavalinkPluginDependencies(plugins)}  server:
    password: "\${LAVALINK_SERVER_PASSWORD}"
    sources:
      youtube: false
      bandcamp: true
      soundcloud: true
      twitch: true
      vimeo: true
      nico: true
      http: true
      local: false
    filters:
      volume: true
      equalizer: true
      karaoke: true
      timescale: true
      tremolo: true
      vibrato: true
      distortion: true
      rotation: true
      channelMix: true
      lowPass: true
    bufferDurationMs: 400
    frameBufferDurationMs: 5000
    opusEncodingQuality: 10
    resamplingQuality: LOW
    trackStuckThresholdMs: 10000
    useSeekGhosting: true
    youtubePlaylistLoadLimit: 6
    playerUpdateInterval: 5
    youtubeSearchEnabled: true
    soundcloudSearchEnabled: true
    gc-warnings: true

metrics:
  prometheus:
    enabled: false
    endpoint: /metrics

sentry:
  dsn: ""
  environment: ""

logging:
  level:
    root: INFO
    lavalink: INFO
${lavalinkPluginConfigs(plugins)}`.trim()
});

export const pluginsGitkeepTemplate = {
	name: ".gitkeep",
	path: `${DOCKER_DIR}/lavalink/plugins`,
	content: ""
};

export function lavalinkModuleUpdates(withConfigModule: boolean) {
	return {
		importLavalink: {
			replacer: 'import { NecordModule } from "necord";',
			content: 'import { NecordModule } from "necord";import { NecordLavalinkModule } from "@necord/lavalink";'
		},
		importCommands: {
			replacer: 'import { NecordCommand } from "./necord.command";',
			content: `import { NecordCommand } from "./necord.command";
import { PlayCommand } from "./commands/play/play.command";
import { LavalinkListenersService } from "./lavalink-listeners.service";`
		},
		providers: {
			replacer: "providers: [NecordService, NecordCommand",
			content: "providers: [NecordService, NecordCommand, PlayCommand, LavalinkListenersService"
		},
		moduleConfig: {
			content: withConfigModule
				? `
    NecordLavalinkModule.forRootAsync({
      inject: [lavalinkConfig.KEY],
      useFactory: (config: LavalinkConfig) => ({ nodes: [config] })
    })`
				: `
    NecordLavalinkModule.forRoot({
      nodes: [
				{
					authorization: process.env.DISCORD_LAVALINK_PASSWORD,
					host: process.env.DISCORD_LAVALINK_HOST,
					port: Number(process.env.DISCORD_LAVALINK_PORT),
				},
			],
    })
`
		}
	};
}

export const lavalinkConfigNamespace: ConfigNamespace = {
	name: "lavalink",
	validators: ["IsNotEmpty", "IsPort", "IsString"],
	environment: `
  @IsString()
  @IsNotEmpty()
  public DISCORD_LAVALINK_PASSWORD!: string;

  @IsString()
  @IsNotEmpty()
  public DISCORD_LAVALINK_HOST!: string;

  @IsPort()
  public DISCORD_LAVALINK_PORT!: string;
`,
	config: `
  authorization: env.DISCORD_LAVALINK_PASSWORD,
  host: env.DISCORD_LAVALINK_HOST,
  port: Number(env.DISCORD_LAVALINK_PORT)
`
};
