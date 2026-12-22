import { useTranslations } from "next-intl";
import { useController, useFormContext, useWatch } from "react-hook-form";
import { hasAvailableChoices } from "@/constants/module-options";
import {
	linterFormatterRequiredModules,
	type ModuleName,
	missingRequirements,
	moduleConflicts
} from "@/constants/modules";
import {
	type CompatibilitySelection,
	isModuleSupported,
	mainTypeLabels,
	moduleNodeVersions
} from "@/constants/nest-versions";
import { useChoiceContext } from "@/hooks/use-choice-context";
import { useModuleOptions } from "@/hooks/use-module-options";
import { SelectableCard } from "./selectable-card";

interface Props {
	title: string;
	name: ModuleName;
	description: string;
	iconType: "svg" | "png";
	/** Titles of the modules by name, to explain conflicts */
	titles: Record<string, string>;
}

export function ModuleCard({ title, name, description, iconType, titles }: Props) {
	const t = useTranslations("Generator.Modules");
	const { control } = useFormContext();
	const { field } = useController({
		name: "modules",
		control
	});
	const [linterFormatter, nestVersion, nodeVersion] = useWatch({
		control,
		name: ["linterFormatter", "nestVersion", "nodeVersion"]
	}) as [string | null, CompatibilitySelection["nestVersion"], string];
	const context = useChoiceContext();
	const { docker, mainType } = context;

	const selected: ModuleName[] = field.value ?? [];
	const isSelected = selected.includes(name);
	const { summary, action, dialog, open } = useModuleOptions(name, title, isSelected);
	const conflicts = (moduleConflicts[name] ?? []).filter((module) => selected.includes(module));
	const missing = missingRequirements(name, selected);

	const isSupported = isModuleSupported(name, { nestVersion, mainType, nodeVersion });
	const nodeVersions = moduleNodeVersions[name];
	const unmetRequirements = [
		!(docker || hasAvailableChoices(name, context)) && t("dockerMissing"),
		linterFormatterRequiredModules.includes(name) && !linterFormatter && t("linterMissing"),
		missing.length > 0 && t("requires", { modules: missing.map((module) => titles[module]).join(", ") }),
		conflicts.length > 0 && t("conflictsWith", { modules: conflicts.map((module) => titles[module]).join(", ") })
	].filter((reason): reason is string => Boolean(reason));
	const disabledReasons = isSupported
		? unmetRequirements
		: nodeVersions && !nodeVersions.includes(nodeVersion as never)
			? [t("nodeVersionUnsupported", { versions: nodeVersions.join(t("or")) })]
			: [t("unsupported", { nestVersion, mainType: mainTypeLabels[mainType] })];

	function toggleModule() {
		field.onChange(isSelected ? selected.filter((module) => module !== name) : [...selected, name]);
		if (!isSelected) open();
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
				summary={summary}
				action={action}
			/>
			{dialog}
		</>
	);
}
