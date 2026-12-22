import { SearchX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { modules } from "@/constants";
import { type Architecture, architectures } from "@/constants/architectures";
import { type Logger, loggers } from "@/constants/loggers";
import type { ModuleName } from "@/constants/modules";
import { type Validator, validators } from "@/constants/validators";
import { ModuleCategory } from "@/types/module";
import { ArchitectureCard } from "./architecture-card";
import { DockerCard } from "./docker-card";
import { LinterFormatterCard } from "./linter-formatter-card";
import { LoggerCard } from "./logger-card";
import { ModuleCard } from "./module-card";
import type { ModuleFilter } from "./module-category-filter";
import { TestRunnerCard } from "./test-runner-card";
import { ValidatorCard } from "./validator-card";

interface Props {
	filter: ModuleFilter;
	term: string;
}

interface ListItem {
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

function useSelectedNames(): Set<string> {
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

export function ModulesList({ filter, term }: Props) {
	const t = useTranslations("Generator");
	const selectedNames = useSelectedNames();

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

	const search = term.trim().toLowerCase();
	const visible = items.filter(({ name, title, description, category }) => {
		if (filter === "selected" && !selectedNames.has(name)) return false;
		if (filter && filter !== "selected" && category !== filter) return false;
		return [name, title, description].some((text) => text.toLowerCase().includes(search));
	});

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

	if (visible.length === 0) {
		return (
			<div className="text-muted-foreground flex flex-col items-center gap-2 py-12 text-center">
				<SearchX aria-hidden className="size-8" />
				<p className="text-sm">{t(filter === "selected" && !search ? "Filter.noneSelected" : "Filter.noResults")}</p>
			</div>
		);
	}

	return (
		<div className="@container space-y-5">
			{Object.values(ModuleCategory).map((category) => {
				const cards = visible.filter((item) => item.category === category);
				if (cards.length === 0) return null;
				return (
					<section key={category} className="space-y-2">
						<h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
							{t(`Filter.categories.${category}`)}
						</h3>
						<div className="grid grid-cols-1 gap-3 @lg:grid-cols-2 @6xl:grid-cols-3">{cards.map(renderCard)}</div>
					</section>
				);
			})}
		</div>
	);
}
