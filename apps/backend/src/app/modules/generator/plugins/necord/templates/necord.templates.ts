import type { ConfigNamespace } from "../../../core/config-namespaces.js";

/**
 * Necord Core templates - Discord bot framework for NestJS
 */

/** Intents a bot can request; the privileged ones also have to be turned on in the Discord developer portal */
export const NECORD_INTENTS = [
	"Guilds",
	"GuildMembers",
	"GuildModeration",
	"GuildExpressions",
	"GuildIntegrations",
	"GuildWebhooks",
	"GuildInvites",
	"GuildVoiceStates",
	"GuildPresences",
	"GuildMessages",
	"GuildMessageReactions",
	"GuildMessageTyping",
	"GuildMessagePolls",
	"DirectMessages",
	"DirectMessageReactions",
	"DirectMessageTyping",
	"DirectMessagePolls",
	"MessageContent",
	"GuildScheduledEvents",
	"AutoModerationConfiguration",
	"AutoModerationExecution"
] as const;

const intentFlags = (intents: string[]) => intents.map((intent) => `IntentsBitField.Flags.${intent}`).join(", ");

export function necordModuleTemplate(withConfigModule: boolean, intents: string[], withLavalink = false) {
	const configs = [
		"type DiscordConfig",
		"discordConfig",
		...(withLavalink ? ["type LavalinkConfig", "lavalinkConfig"] : [])
	];

	return {
		name: "necord.module.ts",
		path: "src/modules/necord",
		content: `
import { Module } from "@nestjs/common";
${withConfigModule ? `import { ${configs.join(", ")} } from "@/config";` : ""}
import { NecordModule } from "necord";
import { NecordService } from "./necord.service";
import { NecordCommand } from "./necord.command";
import { IntentsBitField } from "discord.js";

@Module({
  imports: [
    NecordModule.${
			withConfigModule
				? `forRootAsync({
      inject: [discordConfig.KEY],
      useFactory: (config: DiscordConfig) => ({
        token: config.token,
        intents: [${intentFlags(intents)}],
        development: [config.developmentGuildId]
      })
    })`
				: `forRoot({
      token: process.env.DISCORD_TOKEN,
      intents: [${intentFlags(intents)}],
      development: [process.env.DISCORD_DEVELOPMENT_GUILD_ID]
    })`
		}
  ],
  providers: [NecordService, NecordCommand]
})
export class NecordWrapperModule {}
`.trim()
	};
}

export const necordServiceTemplate = {
	name: "necord.service.ts",
	path: "src/modules/necord",
	content: `
import { Injectable, Logger } from "@nestjs/common";
import { Once, On, Context, ContextOf } from "necord";

@Injectable()
export class NecordService {
  private readonly logger = new Logger(NecordService.name);

  @Once("ready")
  public onReady(@Context() [client]: ContextOf<"ready">) {
    this.logger.log(\`Bot logged in as \${client.user.username}\`);
  }

  @On("warn")
  public onWarn(@Context() [message]: ContextOf<"warn">) {
    this.logger.warn(message);
  }
}
`.trim()
};

export const necordCommandTemplate = {
	name: "necord.command.ts",
	path: "src/modules/necord",
	content: `
import { Injectable } from "@nestjs/common";
import { Context, SlashCommand, SlashCommandContext } from "necord";

@Injectable()
export class NecordCommand {
  @SlashCommand({
    name: "ping",
    description: "Pong!"
  })
  public async onPing(@Context() [interaction]: SlashCommandContext) {
    return interaction.reply({ content: "Pong!" });
  }

  //MoreOptions?
}
`.trim()
};

/** `discord` namespace; the localization extension adds the locale it falls back to */
export const discordConfigNamespace = (withLocalization: boolean): ConfigNamespace => ({
	name: "discord",
	validators: ["IsNotEmpty", "IsString"],
	environment: `
  @IsString()
  @IsNotEmpty()
  public DISCORD_TOKEN!: string;

  @IsString()
  @IsNotEmpty()
  public DISCORD_DEVELOPMENT_GUILD_ID!: string;
${
	withLocalization
		? `
  @IsString()
  @IsNotEmpty()
  public DISCORD_FALLBACK_LOCALE!: string;
`
		: ""
}`,
	config: `
  token: env.DISCORD_TOKEN,
  developmentGuildId: env.DISCORD_DEVELOPMENT_GUILD_ID${withLocalization ? ",\n  fallbackLocale: env.DISCORD_FALLBACK_LOCALE" : ""}
`
});

export const necordFileUpdates = {
	dotenv: {
		content: "DISCORD_TOKEN=\nDISCORD_DEVELOPMENT_GUILD_ID="
	}
};
