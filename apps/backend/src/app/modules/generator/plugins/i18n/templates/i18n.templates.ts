import type { ConfigNamespace } from "../../../core/config-namespaces.js";
import { ASSETS_DIR } from "../../../core/project-layout.js";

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

/** NestJS 11 keeps nestjs-i18n; NestJS 12 uses the official @nestjs/i18n */
export type I18nLibrary = "nestjs-i18n" | "@nestjs/i18n";

const officialResolvers: Record<I18nResolver, { className: string; entry: string }> = {
	query: { className: "QueryLocaleResolver", entry: 'new QueryLocaleResolver("lang")' },
	"accept-language": { className: "AcceptLanguageLocaleResolver", entry: "new AcceptLanguageLocaleResolver()" },
	header: { className: "HeaderLocaleResolver", entry: 'new HeaderLocaleResolver("x-lang")' }
};

interface I18nModuleOptions {
	library: I18nLibrary;
	languages: readonly I18nLanguage[];
	withConfigModule: boolean;
	fallbackLanguage: I18nLanguage;
	/** Tried in this order */
	resolvers: I18nResolver[];
}

export function i18nOptionsTemplate(options: I18nModuleOptions) {
	return options.library === "@nestjs/i18n" ? officialOptionsTemplate(options) : communityOptionsTemplate(options);
}

/** How AppModule registers the module: `I18nModule.<method>(i18nOptions)` */
export const i18nRegistration = (withConfigModule: boolean) =>
	`I18nModule.${withConfigModule ? "forRootAsync" : "forRoot"}(i18nOptions)`;

const CONFIG_IMPORTS =
	'import { type AppConfig, appConfig } from "./app.config";\nimport { type I18nConfig, i18nConfig } from "./i18n.config";';
const LOCALES = 'join(ASSETS_DIR, "i18n")';
/** What tools generate lives in src/__generated__ */
const TYPES_OUTPUT = 'join(process.cwd(), "src/__generated__/i18n.generated.ts")';

function officialOptionsTemplate({
	languages,
	withConfigModule,
	fallbackLanguage,
	resolvers: chosen
}: I18nModuleOptions) {
	const used = I18N_RESOLVERS.filter((name) => chosen.includes(name)).map((name) => officialResolvers[name]);
	const locales = `supportedLocales: [${languages.map((language) => `"${language}"`).join(", ")}]`;
	const loader = (watch: string) => `new JsonI18nLoader({ path: ${LOCALES}, watch: ${watch} })`;
	const resolverList = `resolvers: [${used.map(({ entry }) => entry).join(", ")}]`;

	return {
		name: "i18n.options.ts",
		path: "src/config",
		content: `
import { join } from "node:path";
import { I18nModule, JsonI18nLoader, ${used.map(({ className }) => className).join(", ")} } from "@nestjs/i18n";
import { ASSETS_DIR } from "@/common/assets";
${withConfigModule ? CONFIG_IMPORTS : ""}

/** Translations in src/assets/i18n/<language>/*.json. Resolvers run in order: the first supported language wins, then the default one */
export const i18nOptions = ${
			withConfigModule
				? `{
  inject: [i18nConfig.KEY, appConfig.KEY],
  useFactory: (config: I18nConfig, app: AppConfig) => ({
    defaultLocale: config.fallbackLanguage,
    ${locales},
    loader: ${loader("!app.isProduction")}
  }),
  ${resolverList}
} satisfies Parameters<typeof I18nModule.forRootAsync>[0];`
				: `{
  defaultLocale: "${fallbackLanguage}",
  ${locales},
  loader: ${loader('process.env.NODE_ENV !== "production"')},
  ${resolverList}
} satisfies Parameters<typeof I18nModule.forRoot>[0];`
		}
`.trim()
	};
}

function communityOptionsTemplate({ withConfigModule, fallbackLanguage, resolvers: chosen }: I18nModuleOptions) {
	const used = I18N_RESOLVERS.filter((name) => chosen.includes(name)).map((name) => resolvers[name]);
	const resolverList = `resolvers: [${used.map(({ entry }) => entry).join(", ")}]`;

	return {
		name: "i18n.options.ts",
		path: "src/config",
		content: `
import { join } from "node:path";
import { I18nModule, ${used.map(({ className }) => className).join(", ")} } from "nestjs-i18n";
import { ASSETS_DIR } from "@/common/assets";
${withConfigModule ? CONFIG_IMPORTS : ""}

/** Translations in src/assets/i18n/<language>/*.json */
export const i18nOptions = ${
			withConfigModule
				? `{
  inject: [i18nConfig.KEY, appConfig.KEY],
  useFactory: (config: I18nConfig, app: AppConfig) => ({
    fallbackLanguage: config.fallbackLanguage,
    loaderOptions: { path: ${LOCALES}, watch: !app.isProduction },
    // Types of the keys, written on every start outside production (the container is read-only)
    typesOutputPath: app.isProduction ? undefined : ${TYPES_OUTPUT}
  }),
  ${resolverList}
} satisfies Parameters<typeof I18nModule.forRootAsync>[0];`
				: `{
  fallbackLanguage: "${fallbackLanguage}",
  loaderOptions: { path: ${LOCALES}, watch: process.env.NODE_ENV !== "production" },
  // Types of the keys, written on every start outside production (the container is read-only)
  typesOutputPath: process.env.NODE_ENV === "production" ? undefined : ${TYPES_OUTPUT},
  ${resolverList}
} satisfies Parameters<typeof I18nModule.forRoot>[0];`
		}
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
	path: `${ASSETS_DIR}/i18n/${language}`,
	content: JSON.stringify({ hello: translations[language] }, null, 2)
});

export const i18nFileUpdates = (library: I18nLibrary) => ({
	appServiceImport: {
		replacer: 'import { Injectable } from "@nestjs/common";',
		content:
			library === "@nestjs/i18n"
				? 'import { Injectable } from "@nestjs/common";\nimport { I18nService } from "@nestjs/i18n";'
				: 'import { Injectable } from "@nestjs/common";\nimport { I18nContext, I18nService } from "nestjs-i18n";'
	},
	appServiceConstructor: {
		replacer: "export class AppService {",
		content: "export class AppService {\n  public constructor(private readonly i18n: I18nService) {}"
	},
	appServiceMethod: {
		replacer: 'return "Hello World!";',
		// The official module reads the language of the current request by itself
		content:
			library === "@nestjs/i18n"
				? 'return this.i18n.translate("service.hello");'
				: 'return this.i18n.t("service.hello", { lang: I18nContext.current().lang });'
	}
});
