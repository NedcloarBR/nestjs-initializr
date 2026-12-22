import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { modules } from "@/constants";
import { type Architecture, architectures } from "@/constants/architectures";
import { type Logger, loggers } from "@/constants/loggers";
import type { ModuleName } from "@/constants/modules";
import { type Validator, validators } from "@/constants/validators";
import { cn } from "@/lib/utils";
import { ModuleCategory } from "@/types/module";
import { ArchitectureCard } from "./architecture-card";
import { DockerCard } from "./docker-card";
import { LinterFormatterCard } from "./linter-formatter-card";
import { LoggerCard } from "./logger-card";
import { ModuleCard } from "./module-card";
import { TestRunnerCard } from "./test-runner-card";
import { ValidatorCard } from "./validator-card";

export interface ListItem {
	type: "module" | "logger" | "validator" | "architecture" | "linter" | "test" | "docker";
	name: string;
	title: string;
	description: string;
	iconType: "svg" | "png";
	category: ModuleCategory;
}

const linters = [
	{ name: "biome", iconType: "svg" },
	{ name: "eslint-prettier", iconType: "png" },
	{ name: "oxlint-prettier", iconType: "svg" }
] as const;

const testRunners = [
	{ name: "jest", iconType: "svg" },
	{ name: "vitest", iconType: "svg" }
] as const;

export function useSelectedNames(): Set<string> {
	const { control } = useFormContext();
	const [selected, logger, validator, architecture, linterFormatter, testRunner, docker] = useWatch({
		control,
		name: ["modules", "logger", "validator", "architecture", "linterFormatter", "testRunner", "docker"]
	});
	return new Set(
		[...(selected ?? []), logger, validator, architecture, linterFormatter, testRunner, docker && "docker"].filter(
			Boolean
		)
	);
}

/** Every card of the list, sorted by title, and the titles by name */
export function useModuleItems(): { items: ListItem[]; titles: Record<string, string> } {
	const t = useTranslations("Generator");
	const items = useMemo<ListItem[]>(
		() =>
			[
				...modules(t).map((module) => ({ ...module, type: "module" as const })),
				...loggers.map((logger) => ({
					name: logger,
					iconType: "svg" as const,
					type: "logger" as const,
					category: ModuleCategory.LOGGER,
					title: t(`Logger.${logger}.title`),
					description: t(`Logger.${logger}.description`)
				})),
				...validators.map((validator) => ({
					name: validator,
					iconType: "svg" as const,
					type: "validator" as const,
					category: ModuleCategory.VALIDATION,
					title: t(`Validator.${validator}.title`),
					description: t(`Validator.${validator}.description`)
				})),
				...architectures.map((architecture) => ({
					name: architecture,
					iconType: "svg" as const,
					type: "architecture" as const,
					category: ModuleCategory.ARCHITECTURE,
					title: t(`Architecture.${architecture}.title`),
					description: t(`Architecture.${architecture}.description`)
				})),
				...linters.map((linter) => ({
					...linter,
					type: "linter" as const,
					category: ModuleCategory.LINTER_FORMATTER,
					title: t(`LinterFormatter.${linter.name}.title`),
					description: t(`LinterFormatter.${linter.name}.description`)
				})),
				...testRunners.map((runner) => ({
					...runner,
					type: "test" as const,
					category: ModuleCategory.TEST_RUNNER,
					title: t(`TestRunner.${runner.name}.title`),
					description: t(`TestRunner.${runner.name}.description`)
				})),
				{
					type: "docker" as const,
					name: "docker",
					title: "Docker",
					description: t("Docker.description"),
					iconType: "svg" as const,
					category: ModuleCategory.INFRA
				}
			].sort((a, b) => a.title.localeCompare(b.title)),
		[t]
	);
	const titles = useMemo(() => Object.fromEntries(items.map(({ name, title }) => [name, title])), [items]);
	return { items, titles };
}

/** Category of a section, used by the side navigation to link to it */
export const categorySectionId = (category: ModuleCategory) => `category-${category}`;

/** Choices that shape the whole project, one of each; they come right after the project data */
export const PROJECT_CATEGORIES = [
	ModuleCategory.ARCHITECTURE,
	ModuleCategory.VALIDATION,
	ModuleCategory.LOGGER,
	ModuleCategory.LINTER_FORMATTER,
	ModuleCategory.TEST_RUNNER
];

/** Modules the project may add, in the order a backend is usually built */
export const MODULE_CATEGORIES = [
	ModuleCategory.CONFIG,
	ModuleCategory.DATABASE,
	ModuleCategory.INFRA,
	ModuleCategory.DOCUMENTATION,
	ModuleCategory.INTEGRATIONS,
	ModuleCategory.UTILITY
];

/** Name of the choice in single-choice categories, how many are on in the others */
function SectionStatus({
	category,
	cards,
	selectedNames
}: {
	category: ModuleCategory;
	cards: ListItem[];
	selectedNames: Set<string>;
}) {
	const t = useTranslations("Generator");
	const chosen = cards.filter(({ name }) => selectedNames.has(name));
	const label = PROJECT_CATEGORIES.includes(category)
		? chosen.map(({ title }) => title).join(", ")
		: t("Filter.sectionCount", { selected: chosen.length, total: cards.length });
	return (
		<span
			key={label}
			className={cn(
				"animate-swap text-sm font-semibold tracking-normal tabular-nums",
				chosen.length > 0 ? "text-brand" : "text-muted-foreground"
			)}>
			{label}
		</span>
	);
}

export function ModulesList({ categories }: { categories: ModuleCategory[] }) {
	const t = useTranslations("Generator");
	const { items, titles } = useModuleItems();
	const selectedNames = useSelectedNames();

	function renderCard({ type, name, title, description, iconType }: ListItem) {
		const props = { title, description, iconType };
		if (type === "module") return <ModuleCard key={name} {...props} name={name as ModuleName} titles={titles} />;
		if (type === "logger") return <LoggerCard key={name} {...props} name={name as Logger} />;
		if (type === "architecture") return <ArchitectureCard key={name} {...props} name={name as Architecture} />;
		if (type === "validator") return <ValidatorCard key={name} {...props} name={name as Validator} />;
		if (type === "linter") return <LinterFormatterCard key={name} {...props} name={name} />;
		if (type === "test") return <TestRunnerCard key={name} {...props} name={name} />;
		return <DockerCard key={name} />;
	}

	return (
		<div className="@container space-y-14">
			{categories.map((category) => {
				const cards = items.filter((item) => item.category === category);
				return (
					<section key={category} id={categorySectionId(category)} data-nav-section className="space-y-5">
						<h2 className="group/heading flex items-baseline gap-3 text-2xl font-bold tracking-[-0.01em]">
							<a href={`#${categorySectionId(category)}`} className="relative outline-none">
								<span
									aria-hidden
									className="text-brand ease-out-quint absolute top-0 -left-6 -translate-x-1 opacity-0 transition-[opacity,translate] duration-300 group-hover/heading:translate-x-0 group-hover/heading:opacity-100">
									#
								</span>
								{t(`Filter.categories.${category}`)}
							</a>
							<SectionStatus category={category} cards={cards} selectedNames={selectedNames} />
						</h2>
						<div className="grid grid-cols-1 gap-3 @2xl:grid-cols-2 @7xl:grid-cols-3">{cards.map(renderCard)}</div>
					</section>
				);
			})}
		</div>
	);
}
