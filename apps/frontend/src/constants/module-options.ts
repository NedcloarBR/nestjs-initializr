import type { ModuleName } from "./modules";

export interface ModuleOptionChoice {
	value: string;
	label: string;
	/** Icon under `public/icons`, without extension */
	icon?: { name: string; subfolder: string };
}

/** Mirrors the `options` each generator plugin declares in `@Plugin` */
export interface ModuleOption {
	name: string;
	multiple: boolean;
	choices: ModuleOptionChoice[];
	default: string[];
}

/** Choices sent to the backend: a list for `multiple` options, a single value otherwise */
export type ModuleOptionValues = Record<string, Record<string, string | string[]>>;

const prismaOptions: ModuleOption[] = [
	{
		name: "database",
		multiple: false,
		choices: [{ value: "postgres", label: "PostgreSQL", icon: { name: "postgres", subfolder: "database" } }],
		default: ["postgres"]
	}
];

export const moduleOptions: Partial<Record<ModuleName, ModuleOption[]>> = {
	nestwhats: [
		{
			name: "platforms",
			multiple: true,
			choices: [
				{ value: "whatsapp-web.js", label: "whatsapp-web.js" },
				{ value: "baileys", label: "Baileys" }
			],
			default: ["whatsapp-web.js"]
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
