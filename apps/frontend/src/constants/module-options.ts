import { Languages, LayoutDashboard, type LucideIcon, Webhook } from "lucide-react";
import { type ModuleName, normalizeModuleNames } from "./modules";
import type { MainType } from "./nest-versions";

export interface ModuleOptionChoice {
	value: string;
	label: string;
	/** A file under `public/icons`, or a generic icon; options without any icon are listed in a compact grid */
	icon?: { name: string; subfolder: string; iconType: "svg" | "png" } | LucideIcon;
	/** Country code of the flag, for choices that are languages; their name is also shown in the language of the page */
	flag?: string;
	requiresDocker?: boolean;
	platforms?: readonly MainType[];
	nodeVersions?: readonly string[];
}

/** What the project has that choices may need */
export interface ChoiceContext {
	docker: boolean;
	mainType: MainType;
	nodeVersion: string;
}

export type MissingRequirement = "docker" | "platform" | "nodeVersion";

/** Mirrors the `options` each generator plugin declares in `@Plugin` */
export interface ModuleOption {
	name: string;
	multiple: boolean;
	/** Whether a `multiple` option accepts no choice at all */
	optional?: boolean;
	choices: ModuleOptionChoice[];
	default: string[];
	/** Only what is chosen in this other option of the module can be chosen here */
	within?: string;
}

/** Choices sent to the backend: a list for `multiple` options, a single value otherwise */
export type ModuleOptionValues = Record<string, Record<string, string | string[]>>;

const labelled = (values: string[]): ModuleOptionChoice[] => values.map((value) => ({ value, label: value }));

const databaseIcon = (name: string) => ({ name, subfolder: "database", iconType: "svg" }) as const;

const prismaOptions: ModuleOption[] = [
	{
		name: "database",
		multiple: false,
		choices: [
			{ value: "postgres", label: "PostgreSQL", icon: databaseIcon("postgres"), requiresDocker: true },
			{ value: "mysql", label: "MySQL", icon: databaseIcon("mysql"), requiresDocker: true },
			{ value: "mariadb", label: "MariaDB", icon: databaseIcon("mariadb"), requiresDocker: true },
			{ value: "sqlserver", label: "SQL Server", icon: databaseIcon("sqlserver"), requiresDocker: true },
			{
				value: "sqlite",
				label: "SQLite",
				icon: databaseIcon("sqlite"),
				nodeVersions: ["20", "22", "23", "24"]
			}
		],
		default: ["postgres"]
	}
];

const languages: ModuleOptionChoice[] = [
	{ value: "en-US", label: "English", flag: "us" },
	{ value: "pt-BR", label: "Português (Brasil)", flag: "br" },
	{ value: "es-ES", label: "Español", flag: "es" },
	{ value: "fr-FR", label: "Français", flag: "fr" },
	{ value: "de-DE", label: "Deutsch", flag: "de" },
	{ value: "it-IT", label: "Italiano", flag: "it" },
	{ value: "ja-JP", label: "日本語", flag: "jp" },
	{ value: "zh-CN", label: "中文", flag: "cn" }
];

export const moduleOptions: Partial<Record<ModuleName, ModuleOption[]>> = {
	swagger: [
		{
			name: "extensions",
			multiple: true,
			optional: true,
			choices: [
				{
					value: "scalar-api-reference",
					label: "Scalar API Reference",
					icon: { name: "scalar-api-reference", subfolder: "modules", iconType: "png" }
				}
			],
			default: []
		},
		{
			name: "auth",
			multiple: true,
			optional: true,
			choices: [
				{ value: "bearer", label: "Bearer (JWT)" },
				{ value: "basic", label: "Basic" },
				{ value: "api-key", label: "API key" }
			],
			default: []
		}
	],
	graphql: [
		{
			name: "driver",
			multiple: false,
			choices: [
				{ value: "apollo", label: "Apollo" },
				{ value: "mercurius", label: "Mercurius", platforms: ["fastify"] }
			],
			default: ["apollo"]
		}
	],
	husky: [
		{
			name: "hooks",
			multiple: true,
			choices: labelled(["pre-commit", "commit-msg", "pre-push"]),
			default: ["pre-commit", "commit-msg"]
		},
		{
			name: "convention",
			multiple: false,
			choices: [
				{ value: "angular", label: "Angular" },
				{ value: "conventional", label: "Conventional Commits" }
			],
			default: ["angular"]
		}
	],
	i18n: [
		{ name: "languages", multiple: true, choices: languages, default: ["en-US"] },
		{ name: "fallbackLanguage", multiple: false, choices: languages, default: ["en-US"], within: "languages" },
		{
			name: "resolvers",
			multiple: true,
			choices: [
				{ value: "query", label: "?lang=" },
				{ value: "accept-language", label: "Accept-Language" },
				{ value: "header", label: "x-lang" }
			],
			default: ["query", "accept-language", "header"]
		}
	],
	necord: [
		{
			name: "extensions",
			multiple: true,
			optional: true,
			choices: [
				{
					value: "localization",
					label: "@necord/localization",
					icon: { name: "necord-localization", subfolder: "modules", iconType: "svg" }
				},
				{
					value: "pagination",
					label: "@necord/pagination",
					icon: { name: "necord-pagination", subfolder: "modules", iconType: "svg" }
				},
				{
					value: "lavalink",
					label: "@necord/lavalink",
					icon: { name: "necord-lavalink", subfolder: "modules", iconType: "svg" },
					requiresDocker: true
				}
			],
			default: []
		},
		{
			name: "intents",
			multiple: true,
			optional: true,
			choices: labelled([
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
			]),
			default: ["Guilds", "GuildMembers", "GuildMessages", "DirectMessages", "MessageContent"]
		}
	],
	nestwhats: [
		{
			name: "platforms",
			multiple: true,
			choices: [
				{
					value: "whatsapp-web.js",
					label: "whatsapp-web.js",
					icon: { name: "whatsapp-web-js", subfolder: "nestwhats", iconType: "png" }
				},
				{ value: "baileys", label: "Baileys", icon: { name: "baileys", subfolder: "nestwhats", iconType: "png" } }
			],
			default: ["whatsapp-web.js"]
		},
		{
			name: "extensions",
			multiple: true,
			optional: true,
			choices: [
				{ value: "dashboard", label: "Dashboard", icon: LayoutDashboard },
				{ value: "webhook", label: "Webhook", icon: Webhook },
				{ value: "locale", label: "Locale", icon: Languages }
			],
			default: []
		}
	],
	"prisma-standalone": prismaOptions,
	"nestjs-prisma": prismaOptions
};

/** What the project is missing for a choice to be accepted by the generator */
export function findMissingRequirements(choice: ModuleOptionChoice, context: ChoiceContext): MissingRequirement[] {
	const missing: MissingRequirement[] = [];
	if (choice.requiresDocker && !context.docker) missing.push("docker");
	if (choice.platforms?.includes(context.mainType) === false) missing.push("platform");
	if (choice.nodeVersions?.includes(context.nodeVersion) === false) missing.push("nodeVersion");
	return missing;
}

/** Choices to offer in an option: all of them, or only those chosen in the option it depends on */
export function listChoices(
	module: string,
	option: ModuleOption,
	values: ModuleOptionValues | undefined,
	context: ChoiceContext
): ModuleOptionChoice[] {
	const source = moduleOptions[module as ModuleName]?.find(({ name }) => name === option.within);
	if (!source) return option.choices;
	const chosen = getOptionChoices(module, source, values, context);
	return option.choices.filter(({ value }) => chosen.includes(value));
}

/**
 * Current choices of an option that the project supports. Options that need a choice fall back to the default,
 * then to the first choice available (e.g. SQLite while Docker is off).
 */
export function getOptionChoices(
	module: string,
	option: ModuleOption,
	values: ModuleOptionValues | undefined,
	context: ChoiceContext
): string[] {
	const available = listChoices(module, option, values, context)
		.filter((choice) => findMissingRequirements(choice, context).length === 0)
		.map(({ value }) => value);
	const saved = values?.[module]?.[option.name];
	const chosen = available.filter((value) => [saved ?? option.default].flat().includes(value));
	if (chosen.length > 0 || option.optional) return chosen;

	const defaults = available.filter((value) => option.default.includes(value));
	return defaults.length > 0 ? defaults : available.slice(0, 1);
}

/** Whether every option of a module that needs a choice has one the project supports */
export function hasAvailableChoices(module: string, context: ChoiceContext): boolean {
	const options = moduleOptions[module as ModuleName] ?? [];
	return options.every((option) => option.optional || getOptionChoices(module, option, undefined, context).length > 0);
}

/** Choices of the selected modules only, with the defaults filled in */
export function resolveModuleOptions(
	modules: string[],
	values: ModuleOptionValues | undefined,
	context: ChoiceContext
): ModuleOptionValues | undefined {
	const entries = modules.flatMap((module) => {
		const options = moduleOptions[module as ModuleName];
		if (!options) return [];
		const chosen = options.map((option) => {
			const choices = getOptionChoices(module, option, values, context);
			return [option.name, option.multiple ? choices : choices[0]] as const;
		});
		return [[module, Object.fromEntries(chosen)] as const];
	});
	return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/** Modules that became extensions of another one, by the name they had in saved configs */
const legacyExtensions: Record<string, { module: ModuleName; extension: string }> = {
	"necord-localization": { module: "necord", extension: "localization" },
	"necord-pagination": { module: "necord", extension: "pagination" },
	"necord-lavalink": { module: "necord", extension: "lavalink" },
	"scalar-api-reference": { module: "swagger", extension: "scalar-api-reference" }
};

/** Modules and options of a saved config, with the extensions that used to be modules moved to options */
export function normalizeSavedModules(names: string[] = [], options: ModuleOptionValues = {}) {
	const normalized = normalizeModuleNames(names);
	const migrated = { ...options };

	for (const name of normalized) {
		const legacy = legacyExtensions[name];
		if (!legacy) continue;
		const { module, extension } = legacy;
		const extensions = [migrated[module]?.extensions ?? []].flat();
		migrated[module] = { ...migrated[module], extensions: [...new Set([...extensions, extension])] };
	}

	return { modules: normalized.filter((name) => !legacyExtensions[name]), moduleOptions: migrated };
}
