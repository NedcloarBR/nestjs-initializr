import { useTranslations } from "next-intl";
import { useController, useFormContext, useWatch } from "react-hook-form";
import { isValidatorSupported, type Validator } from "@/constants/validators";
import { SelectableCard } from "./selectable-card";

interface Props {
	title: string;
	name: Validator;
	description: string;
	iconType: "svg" | "png";
}

/** Every project validates with one of them: choosing another replaces it, and the chosen one cannot be turned off */
export function ValidatorCard({ title, name, description, iconType }: Props) {
	const t = useTranslations("Generator.Validator");
	const { control } = useFormContext();
	const { field } = useController({ name: "validator", control });
	const nestVersion: string = useWatch({ control, name: "nestVersion" });
	const isSelected = field.value === name;

	return (
		<SelectableCard
			id={`module-${name}`}
			title={title}
			description={description}
			icon={{ name, iconType, subfolder: "validator" }}
			isSelected={isSelected}
			disabledReasons={isValidatorSupported(name, nestVersion) ? [] : [t("requiresNest12")]}
			onToggle={() => {
				if (!isSelected) field.onChange(name);
			}}
		/>
	);
}
