import {
	ArrowLeftRight,
	Cable,
	CaseLower,
	Cloud,
	Cookie,
	FastForward,
	FileClock,
	FileCode,
	FolderClosed,
	Gauge,
	Globe,
	HardDrive,
	KeyRound,
	Languages,
	Layers,
	LayoutDashboard,
	ListChecks,
	ListOrdered,
	type LucideIcon,
	MailWarning,
	MemoryStick,
	MicVocal,
	Music,
	Network,
	Rabbit,
	RadioTower,
	ScrollText,
	Search,
	Send,
	ShieldCheck,
	SlidersHorizontal,
	Sprout,
	SquareTerminal,
	Trash2,
	TvMinimalPlay,
	UserRound,
	Webhook,
	Zap
} from "lucide-react";
import { type Logger, loggerOptionsKey } from "./loggers";
import { type ModuleName, normalizeModuleNames } from "./modules";
import type { MainType } from "./nest-versions";
import type { NodeVersion } from "./node-versions";

/** What can have options: the modules, and the logger */
export type OptionsOwner = ModuleName | typeof loggerOptionsKey;

export interface ModuleOptionChoice {
	value: string;
	label: string;
	/** A file under `public/icons`, or a generic icon; options without any icon are listed in a compact grid */
	icon?: { name: string; subfolder: string; iconType: "svg" | "png" } | LucideIcon;
	/** Country code of the flag, for choices that are languages; their name is also shown in the language of the page */
	flag?: string;
	requiresDocker?: boolean;
	platforms?: readonly MainType[];
	nodeVersions?: readonly NodeVersion[];
	/** At least one of these modules */
	modules?: readonly ModuleName[];
	loggers?: readonly Logger[];
	/** One of these values in an option of a module (selected, or its default) */
	option?: { module: OptionsOwner; name: string; values: readonly string[] };
}

/** What the project has that choices may need */
export interface ChoiceContext {
	docker: boolean;
	mainType: MainType;
	nodeVersion: NodeVersion;
	modules?: readonly string[];
	logger?: Logger | null;
	moduleOptions?: ModuleOptionValues;
}

export type MissingRequirement = "docker" | "platform" | "node" | "module" | "logger" | "option";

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
	/** Shown only while this choice is made in another option of the module */
	shownWith?: { option: string; value: string };
}

/** Choices sent to the backend: a list for `multiple` options, a single value otherwise */
export type ModuleOptionValues = Record<string, Record<string, string | string[]>>;

const moduleIcon = (name: ModuleName) => ({ name, subfolder: "modules", iconType: "svg" as const });

const labelled = (values: string[]): ModuleOptionChoice[] => values.map((value) => ({ value, label: value }));

const labelledWith = (pairs: [value: string, label: string][]): ModuleOptionChoice[] =>
	pairs.map(([value, label]) => ({ value, label }));

const aiIcon = (name: string) => ({ name, subfolder: "ai", iconType: "svg" }) as const;

const databaseIcon = (name: string) => ({ name, subfolder: "database", iconType: "svg" }) as const;

const databaseChoices: ModuleOptionChoice[] = [
	{ value: "postgres", label: "PostgreSQL", icon: databaseIcon("postgres"), requiresDocker: true },
	{ value: "mysql", label: "MySQL", icon: databaseIcon("mysql"), requiresDocker: true },
	{ value: "mariadb", label: "MariaDB", icon: databaseIcon("mariadb"), requiresDocker: true },
	{
		value: "sqlserver",
		label: "SQL Server",
		icon: databaseIcon("sqlserver"),
		requiresDocker: true,
		nodeVersions: ["22", "24"]
	},
	{ value: "sqlite", label: "SQLite", icon: databaseIcon("sqlite") }
];

const databaseOption = (choices: ModuleOptionChoice[]): ModuleOption => ({
	name: "database",
	multiple: false,
	choices,
	default: ["postgres"]
});

const prismaOptions: ModuleOption[] = [databaseOption(databaseChoices)];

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

/** The choices that add something to the line of each request */
const requestLines = { module: loggerOptionsKey, name: "logFields", values: ["requests"] } as const;

export const moduleOptions: Partial<Record<OptionsOwner, ModuleOption[]>> = {
	logger: [
		{
			name: "logFields",
			multiple: true,
			optional: true,
			choices: [
				{ value: "requests", label: "Requests", icon: ArrowLeftRight },
				{ value: "user", label: "User", icon: UserRound, modules: ["authentication"] },
				{ value: "client", label: "IP and browser", icon: Globe, option: requestLines },
				{ value: "query", label: "Query string", icon: Search, option: requestLines },
				{ value: "body", label: "Request body", icon: FileCode, option: requestLines }
			],
			default: ["requests"]
		},
		{
			name: "logFiles",
			multiple: true,
			optional: true,
			choices: [
				{ value: "all", label: "app", icon: ScrollText },
				{ value: "errors", label: "errors", icon: MailWarning },
				{ value: "requests", label: "requests", icon: ArrowLeftRight, option: requestLines },
				{
					value: "security",
					label: "security",
					icon: ShieldCheck,
					modules: ["authentication", "throttler"],
					option: requestLines
				},
				{ value: "jobs", label: "jobs", icon: FileClock, modules: ["schedule", "bullmq"] }
			],
			default: []
		},
		{
			name: "extensions",
			multiple: true,
			optional: true,
			choices: [
				{
					value: "log-viewer",
					label: "Log viewer",
					icon: LayoutDashboard,
					option: {
						module: loggerOptionsKey,
						name: "logFiles",
						values: ["all", "errors", "requests", "security", "jobs"]
					}
				}
			],
			default: []
		}
	],
	authentication: [
		{
			name: "methods",
			multiple: true,
			choices: [
				{ value: "session", label: "Session cookie", icon: Cookie },
				{ value: "jwt", label: "JWT bearer", icon: KeyRound }
			],
			default: ["session"]
		},
		{
			name: "sessionStore",
			multiple: false,
			choices: [
				{ value: "redis", label: "Redis", icon: databaseIcon("redis") },
				{
					value: "typeorm",
					label: "TypeORM",
					icon: moduleIcon("typeorm"),
					option: { module: "typeorm", name: "database", values: ["postgres"] }
				},
				{ value: "memory", label: "Memory", icon: MemoryStick }
			],
			default: ["redis"]
		},
		{
			name: "seed",
			multiple: true,
			optional: true,
			choices: [{ value: "demo-accounts", label: "Demo accounts", icon: UserRound }],
			default: []
		},
		{
			name: "extensions",
			multiple: true,
			optional: true,
			choices: [{ value: "authorization", label: "Authorization", icon: ShieldCheck }],
			default: []
		}
	],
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
	"github-actions": [
		{
			name: "workflows",
			multiple: true,
			choices: labelled(["ci", "dependabot"]),
			default: ["ci", "dependabot"]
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
		},
		{
			name: "lavalinkPlugins",
			multiple: true,
			optional: true,
			shownWith: { option: "extensions", value: "lavalink" },
			choices: [
				{ value: "youtube", label: "YouTube", icon: TvMinimalPlay },
				{ value: "lavasrc", label: "LavaSrc", icon: Music },
				{ value: "lavasearch", label: "LavaSearch", icon: Search },
				{ value: "lavalyrics", label: "LavaLyrics", icon: MicVocal },
				{ value: "sponsorblock", label: "SponsorBlock", icon: FastForward },
				{ value: "dunctebot", label: "DuncteBot", icon: Globe },
				{ value: "lavadspx", label: "LavaDSPX", icon: SlidersHorizontal }
			],
			default: ["youtube"]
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
		},
		{
			name: "baileysAuth",
			multiple: false,
			shownWith: { option: "platforms", value: "baileys" },
			choices: [
				{ value: "files", label: "Files", icon: FolderClosed },
				{
					value: "prisma",
					label: "Prisma",
					icon: moduleIcon("prisma-standalone"),
					modules: ["nestjs-prisma", "prisma-standalone"]
				},
				{ value: "typeorm", label: "TypeORM", icon: moduleIcon("typeorm"), modules: ["typeorm"] },
				{ value: "sequelize", label: "Sequelize", icon: moduleIcon("sequelize"), modules: ["sequelize"] },
				{ value: "mongoose", label: "Mongoose", icon: moduleIcon("mongoose"), modules: ["mongoose"] }
			],
			default: ["files"]
		}
	],
	health: [
		{
			name: "indicators",
			multiple: true,
			choices: [
				{ value: "memory", label: "Memory", icon: MemoryStick },
				{ value: "disk", label: "Disk", icon: HardDrive },
				{ value: "dependencies", label: "Dependencies", icon: Network }
			],
			default: ["memory", "dependencies"]
		}
	],
	throttler: [
		{
			name: "limits",
			multiple: false,
			choices: [
				{ value: "single", label: "Single limit", icon: Gauge },
				{ value: "tiered", label: "Tiered limits", icon: Layers }
			],
			default: ["single"]
		},
		{
			name: "storage",
			multiple: false,
			choices: [
				{ value: "memory", label: "Memory", icon: MemoryStick },
				{ value: "redis", label: "Redis", icon: databaseIcon("redis") }
			],
			default: ["memory"]
		}
	],
	bullmq: [
		{
			name: "extensions",
			multiple: true,
			optional: true,
			choices: [{ value: "board", label: "Bull Board", icon: LayoutDashboard, platforms: ["express", "fastify"] }],
			default: []
		}
	],
	idempotency: [
		{
			name: "idempotencyStore",
			multiple: false,
			choices: [
				{ value: "redis", label: "Redis", icon: databaseIcon("redis") },
				{
					value: "typeorm",
					label: "TypeORM",
					icon: moduleIcon("typeorm"),
					option: { module: "typeorm", name: "database", values: ["postgres"] }
				},
				{ value: "memory", label: "Memory", icon: MemoryStick }
			],
			default: ["redis"]
		}
	],
	outbox: [
		{
			name: "outboxStore",
			multiple: false,
			choices: [
				{
					value: "typeorm",
					label: "TypeORM",
					icon: moduleIcon("typeorm"),
					option: { module: "typeorm", name: "database", values: ["postgres", "mysql", "mariadb"] }
				},
				{ value: "memory", label: "Memory", icon: MemoryStick }
			],
			default: ["memory"]
		},
		{
			name: "extensions",
			multiple: true,
			optional: true,
			choices: [{ value: "dead-letters", label: "Dead letters", icon: MailWarning }],
			default: []
		}
	],
	workflows: [
		{
			name: "workflowStore",
			multiple: false,
			choices: [
				{
					value: "typeorm",
					label: "TypeORM",
					icon: moduleIcon("typeorm"),
					option: { module: "typeorm", name: "database", values: ["postgres", "mysql"] }
				},
				{ value: "memory", label: "Memory", icon: MemoryStick }
			],
			default: ["memory"]
		},
		{
			name: "extensions",
			multiple: true,
			optional: true,
			choices: [{ value: "retention", label: "Retention", icon: Trash2 }],
			default: ["retention"]
		}
	],
	webhooks: [
		{
			name: "webhookStore",
			multiple: false,
			choices: [
				{
					value: "typeorm",
					label: "TypeORM",
					icon: moduleIcon("typeorm"),
					option: { module: "typeorm", name: "database", values: ["postgres", "mysql"] }
				},
				{ value: "memory", label: "Memory", icon: MemoryStick }
			],
			default: ["memory"]
		},
		{
			name: "extensions",
			multiple: true,
			optional: true,
			choices: [{ value: "webhook-routes", label: "Subscriptions", icon: ListChecks }],
			default: ["webhook-routes"]
		}
	],
	mcp: [
		{
			name: "mcpAccess",
			multiple: false,
			choices: [
				{ value: "access-key", label: "API key", icon: KeyRound },
				{ value: "oauth", label: "OAuth 2.1", icon: ShieldCheck }
			],
			default: ["access-key"]
		},
		{
			name: "extensions",
			multiple: true,
			optional: true,
			choices: [{ value: "stdio", label: "stdio", icon: SquareTerminal }],
			default: []
		}
	],
	ai: [
		{
			name: "aiProviders",
			multiple: true,
			choices: [
				{ value: "anthropic", label: "Anthropic", icon: aiIcon("anthropic") },
				{ value: "openai", label: "OpenAI", icon: aiIcon("openai") },
				{ value: "google", label: "Google Gemini", icon: aiIcon("google") },
				{ value: "openai-compatible", label: "OpenAI-compatible", icon: Cable }
			],
			default: ["anthropic"]
		},
		{
			name: "extensions",
			multiple: true,
			optional: true,
			choices: [{ value: "usage-log", label: "Usage log", icon: ScrollText }],
			default: ["usage-log"]
		}
	],
	sentry: [
		{
			name: "extensions",
			multiple: true,
			optional: true,
			choices: [{ value: "profiling", label: "Profiling", icon: Gauge }],
			default: []
		}
	],
	opentelemetry: [
		{
			name: "signals",
			multiple: true,
			choices: [
				{ value: "traces", label: "Traces", icon: Network },
				{ value: "metrics", label: "Metrics", icon: LayoutDashboard },
				{ value: "logs", label: "Logs", icon: ScrollText, loggers: ["pino", "winston"] }
			],
			default: ["traces", "metrics"]
		}
	],
	observe: [
		{
			name: "extensions",
			multiple: true,
			optional: true,
			choices: [
				{ value: "error-source", label: "Source of errors", icon: FileCode },
				{ value: "forward-logs", label: "Logs", icon: ScrollText }
			],
			default: []
		}
	],
	resilience: [
		{
			name: "extensions",
			multiple: true,
			optional: true,
			choices: [{ value: "logger", label: "Logger", icon: ScrollText }],
			default: ["logger"]
		}
	],
	locks: [
		{
			name: "lockStore",
			multiple: false,
			choices: [
				{ value: "redis", label: "Redis", icon: databaseIcon("redis") },
				{
					value: "typeorm",
					label: "TypeORM",
					icon: moduleIcon("typeorm"),
					option: { module: "typeorm", name: "database", values: ["postgres"] }
				},
				{ value: "memory", label: "Memory", icon: MemoryStick }
			],
			default: ["redis"]
		}
	],
	mail: [
		{
			name: "providers",
			multiple: true,
			choices: labelledWith([
				["smtp", "SMTP"],
				["resend", "Resend"],
				["sendgrid", "SendGrid"],
				["postmark", "Postmark"],
				["ses", "Amazon SES"]
			]),
			default: ["smtp"]
		},
		{
			name: "templateEngine",
			multiple: false,
			choices: labelledWith([
				["native", "Native"],
				["handlebars", "Handlebars"],
				["ejs", "EJS"],
				["pug", "Pug"]
			]),
			default: ["native"]
		}
	],
	storage: [
		{
			name: "drivers",
			multiple: true,
			choices: [
				{ value: "local", label: "Local folder", icon: FolderClosed },
				{ value: "s3", label: "S3-compatible", icon: Cloud }
			],
			default: ["local"]
		}
	],
	cache: [
		{
			name: "store",
			multiple: false,
			choices: [
				{ value: "memory", label: "Memory", icon: MemoryStick },
				{ value: "redis", label: "Redis", icon: databaseIcon("redis") }
			],
			default: ["memory"]
		}
	],
	websockets: [
		{
			name: "adapter",
			multiple: false,
			choices: [
				{ value: "socket.io", label: "Socket.IO", icon: Zap },
				{ value: "ws", label: "ws", icon: Cable }
			],
			default: ["socket.io"]
		}
	],
	microservices: [
		{
			name: "transport",
			multiple: false,
			choices: [
				{ value: "tcp", label: "TCP", icon: Cable },
				{ value: "grpc", label: "gRPC", icon: Network },
				{ value: "redis", label: "Redis", icon: databaseIcon("redis") },
				{ value: "rabbitmq", label: "RabbitMQ", icon: Rabbit },
				{ value: "nats", label: "NATS", icon: Send },
				{ value: "kafka", label: "Kafka", icon: Layers },
				{ value: "mqtt", label: "MQTT", icon: RadioTower }
			],
			default: ["tcp"]
		}
	],
	"prisma-standalone": prismaOptions,
	"nestjs-prisma": prismaOptions,
	typeorm: [
		...prismaOptions,
		{
			name: "extensions",
			multiple: true,
			optional: true,
			choices: [
				{ value: "migrations", label: "Migrations", icon: FileClock },
				{ value: "seeds", label: "Seeds", icon: Sprout },
				{ value: "transactions", label: "Transactions", icon: ArrowLeftRight },
				{ value: "list-pagination", label: "Pagination", icon: ListOrdered },
				{ value: "snake-naming", label: "snake_case", icon: CaseLower }
			],
			default: ["migrations", "list-pagination"]
		}
	],
	drizzle: [
		databaseOption(databaseChoices.filter(({ value }) => ["postgres", "mysql", "sqlite"].includes(value))),
		{
			name: "extensions",
			multiple: true,
			optional: true,
			choices: [
				{ value: "auto-migrate", label: "Migrate on startup", icon: FileClock },
				{ value: "db-seed", label: "Seeds", icon: Sprout }
			],
			default: ["auto-migrate"]
		}
	],
	sequelize: prismaOptions
};

/** What the project is missing for a choice to be accepted by the generator */
export function findMissingRequirements(choice: ModuleOptionChoice, context: ChoiceContext): MissingRequirement[] {
	const missing: MissingRequirement[] = [];
	if (choice.requiresDocker && !context.docker) missing.push("docker");
	if (choice.platforms?.includes(context.mainType) === false) missing.push("platform");
	if (choice.nodeVersions?.includes(context.nodeVersion) === false) missing.push("node");
	if (choice.modules && !choice.modules.some((name) => context.modules?.includes(name))) missing.push("module");
	if (choice.loggers && !(context.logger && choice.loggers.includes(context.logger))) missing.push("logger");
	if (choice.option && !hasOptionValue(choice.option, context)) missing.push("option");
	return missing;
}

interface RequiredOption {
	option: ModuleOption;
	choices: ModuleOptionChoice[];
}

/** The option a requirement points to, with the choices it accepts */
export function findRequiredOption({
	module,
	name,
	values
}: NonNullable<ModuleOptionChoice["option"]>): RequiredOption | undefined {
	const option = moduleOptions[module]?.find((candidate) => candidate.name === name);
	return option && { option, choices: option.choices.filter(({ value }) => values.includes(value)) };
}

/** Whether a module is selected with one of the given values in its option */
function hasOptionValue({ module, name, values }: NonNullable<ModuleOptionChoice["option"]>, context: ChoiceContext) {
	const isSelected = module === loggerOptionsKey ? context.logger : context.modules?.includes(module);
	if (!isSelected) return false;
	const fallback = moduleOptions[module]?.find((option) => option.name === name)?.default ?? [];
	const chosen = context.moduleOptions?.[module]?.[name] ?? fallback;
	return [chosen].flat().some((value) => values.includes(value));
}

/** Choices to offer in an option: all of them, or only those chosen in the option it depends on */
export function listChoices(
	module: string,
	option: ModuleOption,
	values: ModuleOptionValues | undefined,
	context: ChoiceContext
): ModuleOptionChoice[] {
	const source = moduleOptions[module as OptionsOwner]?.find(({ name }) => name === option.within);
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

/** Whether the option applies to the current choices of its module (see `shownWith`) */
export function isOptionShown(
	module: string,
	option: ModuleOption,
	values: ModuleOptionValues | undefined,
	context: ChoiceContext
): boolean {
	if (!option.shownWith) return true;
	const { option: name, value } = option.shownWith;
	const source = moduleOptions[module as OptionsOwner]?.find((item) => item.name === name);
	return source ? getOptionChoices(module, source, values, context).includes(value) : true;
}

/** Whether every option of a module that needs a choice has one the project supports */
export function hasAvailableChoices(module: string, context: ChoiceContext): boolean {
	const options = moduleOptions[module as OptionsOwner] ?? [];
	return options.every((option) => option.optional || getOptionChoices(module, option, undefined, context).length > 0);
}

/** Choices of the selected modules and of the logger only, with the defaults filled in */
export function resolveModuleOptions(
	modules: string[],
	values: ModuleOptionValues | undefined,
	context: ChoiceContext
): ModuleOptionValues | undefined {
	const owners = context.logger ? [...modules, loggerOptionsKey] : modules;
	const entries = owners.flatMap((module) => {
		const options = moduleOptions[module as OptionsOwner];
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
