import type { ConfigNamespace } from "../../../core/config-namespaces.js";

/**
 * i18n templates - Generates nestjs-i18n module with translation support
 */

/** State key with the fallback language, set when the project reads the language from a header */
export const I18N_HEADER_LANGUAGE_STATE = "i18n:headerLanguage";

const translations = {
	"en-US": "Hello, World!",
	"pt-BR": "Olá, Mundo!",
	"es-ES": "¡Hola, Mundo!",
	"fr-FR": "Bonjour, le monde !",
	"de-DE": "Hallo, Welt!",
	"it-IT": "Ciao, mondo!",
	"ja-JP": "こんにちは、世界！",
	"zh-CN": "你好，世界！"
} as const;

export type I18nLanguage = keyof typeof translations;
export const I18N_LANGUAGES = Object.keys(translations) as I18nLanguage[];

const resolvers = {
	query: { className: "QueryResolver", entry: '{ use: QueryResolver, options: ["lang", "locale", "language"] }' },
	"accept-language": { className: "AcceptLanguageResolver", entry: "AcceptLanguageResolver" },
	header: { className: "HeaderResolver", entry: 'new HeaderResolver(["x-lang", "x-locale", "x-language"])' }
} as const;

export type I18nResolver = keyof typeof resolvers;
export const I18N_RESOLVERS = Object.keys(resolvers) as I18nResolver[];

interface I18nModuleOptions {
	withConfigModule: boolean;
	fallbackLanguage: I18nLanguage;
	/** Tried in this order */
	resolvers: I18nResolver[];
}

export function i18nModuleTemplate({ withConfigModule, fallbackLanguage, resolvers: chosen }: I18nModuleOptions) {
	const used = I18N_RESOLVERS.filter((name) => chosen.includes(name)).map((name) => resolvers[name]);
	const resolverList = `resolvers: [${used.map(({ entry }) => entry).join(", ")}]`;

	return {
		name: "i18n.module.ts",
		path: "src/modules/i18n",
		content: `
import { Module } from "@nestjs/common";
import { I18nModule, ${used.map(({ className }) => className).join(", ")} } from "nestjs-i18n";
import path from "node:path";
${withConfigModule ? 'import { type AppConfig, appConfig, type I18nConfig, i18nConfig } from "@/config";' : ""}

@Module({
  imports: [
    I18nModule.${
			withConfigModule
				? `forRootAsync({
      imports: [],
      inject: [i18nConfig.KEY, appConfig.KEY],
      useFactory: (config: I18nConfig, app: AppConfig) => ({
        fallbackLanguage: config.fallbackLanguage,
        loaderOptions: {
          path: path.join(__dirname, "/locales/"),
          watch: !app.isProduction
        }
      }),
      ${resolverList},
    })`
				: `forRoot({
      fallbackLanguage: "${fallbackLanguage}",
      loaderOptions: {
        path: path.join(__dirname, "/locales/"),
        watch: true
      },
      ${resolverList},
    })`
		}
  ]
})
export class I18nWrapperModule {}
`.trim()
	};
}

export const i18nConfigNamespace = (
	languages: readonly I18nLanguage[],
	fallbackLanguage: I18nLanguage
): ConfigNamespace => ({
	name: "i18n",
	validators: ["IsIn", "IsOptional"],
	declarations: `
export const SUPPORTED_LANGUAGES = [${languages.map((language) => `"${language}"`).join(", ")}] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];
`,
	environment: `
  @IsOptional()
  @IsIn(SUPPORTED_LANGUAGES)
  public I18N_FALLBACK_LANGUAGE?: SupportedLanguage;
`,
	config: `fallbackLanguage: env.I18N_FALLBACK_LANGUAGE ?? "${fallbackLanguage}"`
});

export const translationTemplate = (language: I18nLanguage) => ({
	name: "service.json",
	path: `src/modules/i18n/locales/${language}`,
	content: JSON.stringify({ hello: translations[language] }, null, 2)
});

export const i18nFileUpdates = {
	appServiceImport: {
		replacer: 'import { Injectable } from "@nestjs/common";',
		content: 'import { Injectable } from "@nestjs/common";\nimport { I18nContext, I18nService } from "nestjs-i18n";'
	},
	appServiceConstructor: {
		replacer: "export class AppService {",
		content: "export class AppService {\n  public constructor(private readonly i18n: I18nService) {}"
	},
	appServiceMethod: {
		replacer: 'return "Hello World!";',
		content: 'return this.i18n.t("service.hello", { lang: I18nContext.current().lang });'
	}
};
