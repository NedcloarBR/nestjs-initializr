import { ASSETS_DIR } from "../../../core/project-layout.js";

/**
 * Necord Localization templates - i18n for Discord bots
 */

/** Commands of the bot are translated in src/assets/i18n/<locale>/discord, next to the other translations */
const DISCORD_FOLDER = "discord";

export const jsonLocaleLoaderTemplate = {
	name: "json-locale.loader.ts",
	path: "src/modules/necord",
	content: `
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

/** Same shape NestedLocalizationAdapter accepts (its type is not exported) */
interface TranslationData {
  [key: string]: string | TranslationData;
}

/**
 * Loads <root>/<locale>/<folder>/<namespace>/<file>.json into { [locale]: { [namespace]: { [file]: json } } }.
 * The other files of <root>/<locale> belong to other modules, such as the i18n of the API
 */
export class JSONLocaleLoader {
  public constructor(
    private readonly root: string,
    private readonly folder: string
  ) {}

  public async loadTranslations(): Promise<Record<string, TranslationData>> {
    const locales: Record<string, TranslationData> = {};

    for (const locale of await readdir(this.root)) {
      const localePath = path.join(this.root, locale, this.folder);
      if (!existsSync(localePath)) continue;
      const namespaces: TranslationData = {};

      for (const namespace of await readdir(localePath)) {
        const namespacePath = path.join(localePath, namespace);
        const files: TranslationData = {};

        for (const file of await readdir(namespacePath)) {
          if (path.extname(file) !== ".json") continue;
          const content = await readFile(path.join(namespacePath, file), "utf-8");
          files[path.basename(file, ".json")] = JSON.parse(content) as TranslationData;
        }

        namespaces[namespace] = files;
      }

      locales[locale] = namespaces;
    }

    return locales;
  }
}
`.trim()
};

export const pingTranslationTemplate = {
	name: "ping.json",
	path: `${ASSETS_DIR}/i18n/en-US/${DISCORD_FOLDER}/commands`,
	content: `
{
  "name": "Ping",
  "description": "Pong!"
}
`.trim()
};

export function necordLocalizationModuleUpdates(withConfigModule: boolean) {
	return {
		moduleImport: {
			replacer: 'import { NecordModule } from "necord";',
			content: `import { NecordModule } from "necord";
import { GuildResolver, NecordLocalizationModule, NestedLocalizationAdapter } from "@necord/localization";${
				withConfigModule
					? '\nimport path from "node:path";\nimport { ASSETS_DIR } from "@/common/assets";\nimport { JSONLocaleLoader } from "./json-locale.loader";'
					: ""
			}`
		},
		moduleConfig: {
			content: withConfigModule
				? `
    NecordLocalizationModule.forRootAsync({
      inject: [discordConfig.KEY],
      useFactory: async (config: DiscordConfig) => ({
        resolvers: GuildResolver,
        adapter: new NestedLocalizationAdapter({
          fallbackLocale: config.fallbackLocale,
          locales: await new JSONLocaleLoader(path.join(ASSETS_DIR, "i18n"), "${DISCORD_FOLDER}").loadTranslations()
        })
      })
    })`
				: `
    NecordLocalizationModule.forRoot({
      resolvers: GuildResolver,
      adapter: new NestedLocalizationAdapter({
        fallbackLocale: "en-US",
        locales: {
          "en-US": {
            "commands": {
              "ping": {
                name: "ping",
                description: "Pong!"
              }
            }
          }
        }
      })
    })
`
		}
	};
}

export const necordLocalizationCommandUpdates = {
	import: {
		replacer: 'import { Injectable } from "@nestjs/common";',
		content: `import { Injectable } from "@nestjs/common";
import { CurrentTranslate, localizationMapByKey, TranslationFn } from "@necord/localization";`
	},
	description: {
		replacer: 'description: "Pong!"',
		content: `description: "Pong!",
    nameLocalizations: localizationMapByKey("commands.ping.name"),
    descriptionLocalizations: localizationMapByKey("commands.ping.description")`
	},
	context: {
		replacer: "@Context() [interaction]: SlashCommandContext",
		content: "@Context() [interaction]: SlashCommandContext, @CurrentTranslate() t: TranslationFn"
	},
	reply: {
		replacer: 'return interaction.reply({ content: "Pong!" });',
		content: `const message = t("commands.ping.description");
    return interaction.reply(message);`
	}
};
