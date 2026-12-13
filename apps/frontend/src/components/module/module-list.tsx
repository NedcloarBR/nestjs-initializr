import { SearchX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { modules } from "@/constants";
import type { ModuleName } from "@/constants/modules";
import { ModuleCategory } from "@/types/module";
import { Module } from ".";
import type { ModuleFilter } from "./module-category-filter";

interface Props {
	filter: ModuleFilter;
	term: string;
}

interface ListItem {
	type: "module" | "linter" | "test" | "docker";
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
	const [selected, linterFormatter, testRunner, docker] = useWatch({
		control,
		name: ["modules", "linterFormatter", "testRunner", "docker"]
	});
	return new Set([...(selected ?? []), linterFormatter, testRunner, docker && "docker"].filter(Boolean));
}

export function ModulesList({ filter, term }: Props) {
	const t = useTranslations("Generator");
	const selectedNames = useSelectedNames();

	const items = useMemo<ListItem[]>(
		() =>
			[
				...modules(t).map((module) => ({ ...module, type: "module" as const })),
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
		if (type === "module") return <Module.Card key={name} {...props} name={name as ModuleName} titles={titles} />;
		if (type === "linter") return <Module.LinterFormatter key={name} {...props} name={name} />;
		if (type === "test") return <Module.TestRunner key={name} {...props} name={name} />;
		return <Module.Docker key={name} />;
	}

	if (visible.length === 0) {
		return (
			<div className="flex flex-col items-center gap-2 py-12 text-center text-muted-foreground">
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
						<h3 className="font-semibold text-muted-foreground text-xs uppercase tracking-wide">
							{t(`Filter.categories.${category}`)}
						</h3>
						<div className="grid @6xl:grid-cols-3 @lg:grid-cols-2 grid-cols-1 gap-3">{cards.map(renderCard)}</div>
					</section>
				);
			})}
		</div>
	);
}
