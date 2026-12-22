import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { LAVALINK_PLUGINS } from "../necord-lavalink/templates/lavalink-plugins.templates.js";
import {
	discordConfigNamespace,
	NECORD_INTENTS,
	necordCommandTemplate,
	necordFileUpdates,
	necordModuleTemplate,
	necordServiceTemplate
} from "./templates/index.js";

/**
 * Necord Plugin - Discord bot framework for NestJS
 *
 * This plugin creates:
 * - src/modules/necord/necord.module.ts (NecordWrapperModule)
 * - src/modules/necord/necord.service.ts (event handlers)
 * - src/modules/necord/necord.command.ts (slash commands)
 * - Updates .env with Discord tokens
 *
 * When config module is enabled:
 * - src/config/discord.config.ts (validated tokens)
 */
@Plugin({
	name: "necord",
	displayName: "Necord",
	description: "Discord bot framework with slash commands and event handling",
	priority: 400,
	options: {
		extensions: {
			multiple: true,
			optional: true,
			enablesPlugins: true,
			values: ["localization", "pagination", "lavalink"],
			default: []
		},
		intents: {
			multiple: true,
			optional: true,
			values: NECORD_INTENTS,
			default: ["Guilds", "GuildMembers", "GuildMessages", "DirectMessages", "MessageContent"]
		},
		// Read by the necord-lavalink plugin, which the lavalink extension turns on
		lavalinkPlugins: { multiple: true, optional: true, values: LAVALINK_PLUGINS, default: ["youtube"] }
	}
})
export class NecordPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("necord") ?? false;
	}

	protected onGenerate(): void {
		const moduleTemplate = necordModuleTemplate(this.withConfig, this.intents, this.hasModule("necord-lavalink"));
		this.createFile(moduleTemplate.name, moduleTemplate.path, moduleTemplate.content);

		this.createFile(necordServiceTemplate.name, necordServiceTemplate.path, necordServiceTemplate.content);
		this.createFile(necordCommandTemplate.name, necordCommandTemplate.path, necordCommandTemplate.content);

		this.appendToFile("", ".env", `\n${necordFileUpdates.dotenv.content}`);

		if (this.withConfig) {
			this.addConfigNamespace(discordConfigNamespace(this.hasModule("necord-localization")));
		}

		this.addPkg("necord");
		this.addPkg("discord.js");

		this.setConstants({
			import: "NecordWrapperModule",
			from: "src/modules/necord/necord.module"
		});
	}

	private get intents(): string[] {
		const intents = this.getOption<string[]>("intents");
		// Lavalink only plays after Discord reports the voice channel of the bot
		return this.hasModule("necord-lavalink") ? [...new Set([...intents, "GuildVoiceStates"])] : intents;
	}
}
