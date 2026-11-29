import { NECORD_CONFIG_IMPORT_ANCHOR } from "../../necord/templates/index.js";
/**
 * Necord Localization templates - i18n for Discord bots
 */

export const jsonLocaleLoaderTemplate = {
	name: "JSONLocale.loader.ts",
	path: "src/modules/necord",
	content: `
import fs from "node:fs";
import path from "node:path";

export class JSONLocaleLoader {
  public constructor(private readonly path: string) {}

  private ignoredFoldersAndFiles = [];

  public async loadTranslations() {
    const locales: Record<string, Record<string, string>> = {};
    const folders = fs
      .readdirSync(this.path)
      .filter((f) => !this.ignoredFoldersAndFiles.includes(f));

    for (const langFolder of folders) {
      const langPath = path.join(this.path, langFolder);
      const namespaces = fs
        .readdirSync(langPath)
        .filter((f) => !this.ignoredFoldersAndFiles.includes(f));
      const langData = {};

      for (const namespace of namespaces) {
        const namespacePath = path.join(langPath, namespace);
        const files = fs
          .readdirSync(namespacePath)
          .filter((f) => !this.ignoredFoldersAndFiles.includes(f));
        const namespaceData = {};

        for (const file of files) {
          const filePath = path.join(namespacePath, file);
          if (path.extname(file) !== ".json") continue;

          const jsonContent = fs.readFileSync(filePath, "utf-8");
          const jsonData = JSON.parse(jsonContent);
          namespaceData[file.replace(".json", "")] = jsonData;
        }

        langData[namespace] = namespaceData;
      }

      locales[langFolder] = langData;
    }
    return locales;
  }
}
`.trim()
};

export const pingTranslationTemplate = {
	name: "ping.json",
	path: "src/common/localization/necord/en-US/commands",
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
import { ${withConfigModule ? "" : "GuildResolver, "}NecordLocalizationModule${withConfigModule ? "" : ", NestedLocalizationAdapter"} } from "@necord/localization";`
		},
		moduleConfig: {
			content: withConfigModule
				? `
    NecordLocalizationModule.forRootAsync({
      inject: [Services.Config],
      useClass: NecordConfig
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

export const necordLocalizationConfigIntegration = {
	importString: {
		path: "src/modules/necord",
		name: "necord.config.ts",
		replacer: NECORD_CONFIG_IMPORT_ANCHOR,
		content: `${NECORD_CONFIG_IMPORT_ANCHOR}
import path from "node:path";
import { GuildResolver, type NecordLocalizationOptions, NestedLocalizationAdapter } from "@necord/localization";
import { JSONLocaleLoader } from "./JSONLocale.loader";`
	},
	configFunction: {
		path: "src/modules/necord",
		name: "necord.config.ts",
		replacer: "// MoreOptions?",
		content: `
    public async createNecordLocalizationOptions(): Promise<NecordLocalizationOptions> {
		return {
			adapter: new NestedLocalizationAdapter({
				fallbackLocale:
					this.config.get("DISCORD_FALLBACK_LOCALE"),
				locales: await new JSONLocaleLoader(
					path.resolve(__dirname, "../../common/localization/necord"),
				).loadTranslations(),
			}),
			resolvers: GuildResolver,
		};
	}

  // MoreOptions?
    `
	},
	envOptions: {
		name: "discord-env.dto.ts",
		path: "src/modules/necord/dtos",
		replacer: "//MoreOptions?",
		content: "@IsString()\n@IsNotEmpty()\npublic readonly DISCORD_FALLBACK_LOCALE!: string;\n\n//MoreOptions?"
	},
	envValidator: {
		name: "discord-env.dto.ts",
		path: "src/modules/necord/dtos",
		replacer: "//MoreOptions_",
		content: "DISCORD_FALLBACK_LOCALE: process.env.DISCORD_FALLBACK_LOCALE,\n//MoreOptions_"
	}
};
