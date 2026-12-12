import { Languages, LayoutDashboard, type LucideIcon, Webhook } from "lucide-react";
import { type ModuleName, normalizeModuleNames } from "./modules";

export interface ModuleOptionChoice {
	value: string;
	label: string;
	/** A file under `public/icons`, or a generic icon for choices without a logo */
	icon: { name: string; subfolder: string; iconType: "svg" | "png" } | LucideIcon;
	requiresDocker?: boolean;
}

/** Mirrors the `options` each generator plugin declares in `@Plugin` */
export interface ModuleOption {
	name: string;
	multiple: boolean;
	/** Whether a `multiple` option accepts no choice at all */
	optional?: boolean;
	choices: ModuleOptionChoice[];
	default: string[];
}

/** Choices sent to the backend: a list for `multiple` options, a single value otherwise */
export type ModuleOptionValues = Record<string, Record<string, string | string[]>>;

const prismaOptions: ModuleOption[] = [
	{
		name: "database",
		multiple: false,
		choices: [
			{ value: "postgres", label: "PostgreSQL", icon: { name: "postgres", subfolder: "database", iconType: "svg" } }
		],
		default: ["postgres"]
	}
];

export const moduleOptions: Partial<Record<ModuleName, ModuleOption[]>> = {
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

/** Current choices of an option, falling back to its default when nothing valid was chosen */
export function getOptionChoices(module: string, option: ModuleOption, values: ModuleOptionValues = {}): string[] {
	const chosen = [values[module]?.[option.name] ?? []].flat();
	const valid = option.choices.map(({ value }) => value).filter((value) => chosen.includes(value));
	return valid.length > 0 ? valid : option.default;
}

/** Choices of the selected modules only, with the defaults filled in */
export function resolveModuleOptions(modules: string[], values?: ModuleOptionValues): ModuleOptionValues | undefined {
	const entries = modules.flatMap((module) => {
		const options = moduleOptions[module as ModuleName];
		if (!options) return [];
		const chosen = options.map((option) => {
			const choices = getOptionChoices(module, option, values);
			return [option.name, option.multiple ? choices : choices[0]] as const;
		});
		return [[module, Object.fromEntries(chosen)] as const];
	});
	return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

const NECORD_EXTENSION_PREFIX = "necord-";

/** Modules and options of a saved config, with the Necord extensions that used to be modules moved to options */
export function normalizeSavedModules(names: string[] = [], options: ModuleOptionValues = {}) {
	const normalized = normalizeModuleNames(names);
	const extensions = normalized
		.filter((name) => name.startsWith(NECORD_EXTENSION_PREFIX))
		.map((name) => name.slice(NECORD_EXTENSION_PREFIX.length));
	const modules = normalized.filter((name) => !name.startsWith(NECORD_EXTENSION_PREFIX));

	return {
		modules,
		moduleOptions: extensions.length > 0 ? { ...options, necord: { ...options.necord, extensions } } : options
	};
}
