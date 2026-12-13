import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { ModuleCategory } from "@/types/module";

/** A category, only what is selected, or everything (null) */
export type ModuleFilter = ModuleCategory | "selected" | null;

interface Props {
	value: ModuleFilter;
	selectedCount: number;
	onSelect: (filter: ModuleFilter) => void;
}

export function ModuleCategoryFilter({ value, selectedCount, onSelect }: Props) {
	const t = useTranslations("Generator.Filter");
	const filters: { value: ModuleFilter; label: string }[] = [
		{ value: null, label: t("allCategories") },
		{ value: "selected", label: t("selected", { count: selectedCount }) },
		...Object.values(ModuleCategory).map((category) => ({ value: category, label: t(`categories.${category}`) }))
	];

	return (
		<fieldset className="flex flex-wrap gap-1.5">
			<legend className="sr-only">{t("selectCategory")}</legend>
			{filters.map((filter) => (
				<button
					key={filter.label}
					type="button"
					aria-pressed={filter.value === value}
					onClick={() => onSelect(filter.value)}
					className={cn(
						"cursor-pointer rounded-full border px-2.5 py-1 font-medium text-xs outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
						filter.value === value
							? "border-primary bg-primary text-primary-foreground"
							: "border-border text-muted-foreground hover:bg-accent hover:text-foreground"
					)}>
					{filter.label}
				</button>
			))}
		</fieldset>
	);
}
