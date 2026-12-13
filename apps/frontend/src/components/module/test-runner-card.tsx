import { useTranslations } from "next-intl";
import { useController, useFormContext, useWatch } from "react-hook-form";
import { type CompatibilitySelection, isJestSupported } from "@/constants/nest-versions";
import { SelectableCard } from "./selectable-card";

interface Props {
	title: string;
	name: string;
	description: string;
	iconType: "svg" | "png";
}

/** Only one test runner is used at a time, so choosing the other one replaces it */
export function TestRunnerCard({ title, name, description, iconType }: Props) {
	const { control } = useFormContext();
	const { field } = useController({
		name: "testRunner",
		control
	});

	const t = useTranslations("Generator.TestRunner");
	const [nestVersion, moduleFormat, nodeVersion, mainType] = useWatch({
		control,
		name: ["nestVersion", "moduleFormat", "nodeVersion", "mainType"]
	}) as [
		CompatibilitySelection["nestVersion"],
		CompatibilitySelection["moduleFormat"],
		string,
		CompatibilitySelection["mainType"]
	];
	const isUnsupported = name === "jest" && !isJestSupported({ nestVersion, moduleFormat, nodeVersion, mainType });
	const isSelected = field.value === name;

	return (
		<SelectableCard
			id={`module-${name}`}
			title={title}
			description={description}
			icon={{ name, iconType, subfolder: "testRunner" }}
			isSelected={isSelected}
			disabledReasons={isUnsupported ? [t("jestUnsupportedOnNest12")] : []}
			onToggle={() => field.onChange(isSelected ? null : name)}
		/>
	);
}
