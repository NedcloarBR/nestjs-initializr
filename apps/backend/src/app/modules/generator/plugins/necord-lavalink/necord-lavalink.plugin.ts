import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { COMPOSE_FILE, composeFile } from "../../core/docker-contributions.js";
import { randomSecret } from "../../core/env-secrets.js";
import {
	type LavalinkPlugin,
	lavalinkApplicationYmlTemplate,
	lavalinkConfigNamespace,
	lavalinkDockerfileTemplate,
	lavalinkListenersTemplate,
	lavalinkModuleUpdates,
	lavalinkService,
	lyricsCommandTemplate,
	playCommandTemplate,
	pluginsGitkeepTemplate,
	queryDtoTemplate,
	resolveLavalinkPlugins,
	sourceAutocompleteTemplate
} from "./templates/index.js";

/**
 * Necord Lavalink Plugin - Music player integration for Discord bots
 *
 * This plugin adds:
 * - Play command with source autocomplete
 * - Lavalink listeners service
 * - Docker setup for Lavalink server
 * - application.yml configuration
 *
 * Requires: necord plugin
 */
@Plugin({
	name: "necord-lavalink",
	displayName: "Necord Lavalink",
	description: "Music player with Lavalink for Discord bots",
	priority: 350,
	dependencies: ["necord"]
})
export class NecordLavalinkPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("necord-lavalink") ?? false;
	}

	protected onGenerate(): void {
		const plugins = resolveLavalinkPlugins(
			(this.ctx.metadata.moduleOptions?.necord?.lavalinkPlugins ?? ["youtube"]) as LavalinkPlugin[]
		);
		const playCommand = playCommandTemplate(plugins);
		const sourceAutocomplete = sourceAutocompleteTemplate(plugins);
		const dockerfile = lavalinkDockerfileTemplate(plugins);
		const applicationYml = lavalinkApplicationYmlTemplate(plugins);
		const moduleUpdates = lavalinkModuleUpdates(this.withConfig);

		if (this.withConfig) {
			this.addConfigNamespace(lavalinkConfigNamespace);
		}

		this.appendToFile("", ".env", `DISCORD_LAVALINK_PASSWORD=${randomSecret("lavalink")}`);
		this.appendToFile("", ".env", 'DISCORD_LAVALINK_HOST="localhost"');
		this.appendToFile("", ".env", "DISCORD_LAVALINK_PORT=2333");

		this.createFile(lavalinkListenersTemplate.name, lavalinkListenersTemplate.path, lavalinkListenersTemplate.content);

		this.createFile(playCommand.name, playCommand.path, playCommand.content);
		this.createFile(queryDtoTemplate.name, queryDtoTemplate.path, queryDtoTemplate.content);
		this.createFile(sourceAutocomplete.name, sourceAutocomplete.path, sourceAutocomplete.content);

		this.createFile(dockerfile.name, dockerfile.path, dockerfile.content);
		if (this.withDocker) {
			this.addDocker({
				service: lavalinkService,
				environment: ["DISCORD_LAVALINK_HOST=lavalink", "DISCORD_LAVALINK_PORT=2333"]
			});
		} else {
			this.createFile(COMPOSE_FILE, "", composeFile([lavalinkService]));
		}
		this.createFile(applicationYml.name, applicationYml.path, applicationYml.content);
		this.createFile(pluginsGitkeepTemplate.name, pluginsGitkeepTemplate.path, pluginsGitkeepTemplate.content);

		this.replaceInFile(
			"src/modules/necord",
			"necord.module.ts",
			moduleUpdates.importLavalink.replacer,
			moduleUpdates.importLavalink.content
		);
		this.replaceInFile(
			"src/modules/necord",
			"necord.module.ts",
			moduleUpdates.importCommands.replacer,
			moduleUpdates.importCommands.content
		);
		this.replaceInFile(
			"src/modules/necord",
			"necord.module.ts",
			moduleUpdates.providers.replacer,
			moduleUpdates.providers.content
		);

		if (plugins.includes("lavalyrics")) this.addLyricsCommand();

		this.addPkg("@necord/lavalink");
		this.addPkg("lavalink-client");

		this.setConstants({
			importIn: "src/modules/necord/necord.module.ts",
			importArray: moduleUpdates.moduleConfig.content
		});
	}

	private addLyricsCommand(): void {
		this.createFile(lyricsCommandTemplate.name, lyricsCommandTemplate.path, lyricsCommandTemplate.content);
		this.replaceInFile(
			"src/modules/necord",
			"necord.module.ts",
			'import { PlayCommand } from "./commands/play/play.command";',
			'import { PlayCommand } from "./commands/play/play.command";\nimport { LyricsCommand } from "./commands/lyrics/lyrics.command";'
		);
		this.replaceInFile("src/modules/necord", "necord.module.ts", "PlayCommand, ", "PlayCommand, LyricsCommand, ");
	}
}
