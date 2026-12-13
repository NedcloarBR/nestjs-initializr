import { useController, useFormContext } from "react-hook-form";
import { linterFormatterRequiredModules, type ModuleName } from "@/constants/modules";
import { SelectableCard } from "./selectable-card";

interface Props {
	title: string;
	name: string;
	description: string;
	iconType: "svg" | "png";
}

/** Only one linter is used at a time, so choosing another one replaces it */
export function LinterFormatterCard({ title, name, description, iconType }: Props) {
	const { control } = useFormContext();
	const { field } = useController({
		name: "linterFormatter",
		control
	});

	const { field: modulesField } = useController({
		name: "modules",
		control
	});

	const isSelected = field.value === name;

	function toggleLinterFormatter() {
		if (isSelected) {
			const updatedModules = modulesField.value.filter(
				(mod: ModuleName) => !linterFormatterRequiredModules.includes(mod)
			);

			modulesField.onChange(updatedModules);
		}
		field.onChange(isSelected ? null : name);
	}

	return (
		<SelectableCard
			id={`module-${name}`}
			title={title}
			description={description}
			icon={{ name, iconType, subfolder: "linterFormatter" }}
			isSelected={isSelected}
			onToggle={toggleLinterFormatter}
		/>
	);
}
