import { Settings2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useController, useFormContext, useWatch } from "react-hook-form";
import {
	type ChoiceContext,
	getOptionChoices,
	hasAvailableChoices,
	type ModuleOption,
	type ModuleOptionValues,
	moduleOptions
} from "@/constants/module-options";
import { linterFormatterRequiredModules, type ModuleName, moduleConflicts } from "@/constants/modules";
import { type CompatibilitySelection, isModuleSupported, mainTypeLabels } from "@/constants/nest-versions";
import { useChoiceContext } from "@/hooks/use-choice-context";
import { Button } from "../ui";
import { ModuleOptionsDialog } from "./module-options-dialog";
import { SelectableCard } from "./selectable-card";

const MAX_SUMMARY_ITEMS = 4;

interface Props {
	title: string;
	name: ModuleName;
	description: string;
	iconType: "svg" | "png";
	/** Titles of the modules by name, to explain conflicts */
	titles: Record<string, string>;
}

function summarizeOptions(
	name: ModuleName,
	options: ModuleOption[],
	values: ModuleOptionValues | undefined,
	context: ChoiceContext
): string[] {
	const labels = options.flatMap((option) => {
		const chosen = getOptionChoices(name, option, values, context);
		return option.choices.filter(({ value }) => chosen.includes(value)).map(({ label }) => label);
	});
	const unique = [...new Set(labels)];
	const hidden = unique.length - MAX_SUMMARY_ITEMS;
	return hidden > 0 ? [...unique.slice(0, MAX_SUMMARY_ITEMS), `+${hidden}`] : unique;
}

export function ModuleCard({ title, name, description, iconType, titles }: Props) {
	const t = useTranslations("Generator.Modules");
	const tOptions = useTranslations("Generator.ModuleOptions");
	const { control } = useFormContext();
	const { field } = useController({
		name: "modules",
		control
	});
	const [isOptionsOpen, setIsOptionsOpen] = useState(false);

	const [linterFormatter, optionValues, nestVersion, moduleFormat] = useWatch({
		control,
		name: ["linterFormatter", "moduleOptions", "nestVersion", "moduleFormat"]
	}) as [
		string | null,
		ModuleOptionValues | undefined,
		CompatibilitySelection["nestVersion"],
		CompatibilitySelection["moduleFormat"]
	];
	const context = useChoiceContext();
	const { docker, mainType, nodeVersion } = context;

	const selected: ModuleName[] = field.value ?? [];
	const isSelected = selected.includes(name);
	const options = moduleOptions[name];
	const conflicts = (moduleConflicts[name] ?? []).filter((module) => selected.includes(module));

	const isSupported = isModuleSupported(name, { nestVersion, moduleFormat, nodeVersion, mainType });
	const unmetRequirements = [
		!(docker || hasAvailableChoices(name, context)) && t("dockerMissing"),
		linterFormatterRequiredModules.includes(name) && !linterFormatter && t("linterMissing"),
		conflicts.length > 0 && t("conflictsWith", { modules: conflicts.map((module) => titles[module]).join(", ") })
	].filter((reason): reason is string => Boolean(reason));
	const disabledReasons = isSupported
		? unmetRequirements
		: [t("unsupported", { nestVersion, nodeVersion, mainType: mainTypeLabels[mainType] })];

	function toggleModule() {
		field.onChange(isSelected ? selected.filter((module) => module !== name) : [...selected, name]);
		if (!isSelected && options) setIsOptionsOpen(true);
	}

	return (
		<>
			<SelectableCard
				id={`module-${name}`}
				title={title}
				description={description}
				icon={{ name, iconType, subfolder: "modules" }}
				isSelected={isSelected}
				disabledReasons={disabledReasons}
				onToggle={toggleModule}
				summary={options && isSelected ? summarizeOptions(name, options, optionValues, context) : []}
				action={
					options &&
					isSelected && (
						<Button
							type="button"
							variant="ghost"
							size="sm"
							className="h-6 cursor-pointer"
							onClick={() => setIsOptionsOpen(true)}>
							<Settings2 className="size-4" />
							<span className="sr-only">{tOptions("configure", { module: title })}</span>
						</Button>
					)
				}
			/>
			{options && (
				<ModuleOptionsDialog
					module={name}
					title={title}
					options={options}
					isOpen={isOptionsOpen}
					onOpenChange={setIsOptionsOpen}
				/>
			)}
		</>
	);
}
