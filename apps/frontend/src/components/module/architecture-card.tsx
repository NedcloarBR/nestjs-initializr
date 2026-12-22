import { useController, useFormContext } from "react-hook-form";
import type { Architecture } from "@/constants/architectures";
import { SelectableCard } from "./selectable-card";

interface Props {
	title: string;
	name: Architecture;
	description: string;
	iconType: "svg" | "png";
}

/** Every project follows one: choosing another replaces it, and the chosen one cannot be turned off */
export function ArchitectureCard({ title, name, description, iconType }: Props) {
	const { control } = useFormContext();
	const { field } = useController({ name: "architecture", control });
	const isSelected = field.value === name;

	return (
		<SelectableCard
			id={`module-${name}`}
			title={title}
			description={description}
			icon={{ name, iconType, subfolder: "architecture" }}
			isSelected={isSelected}
			disabledReasons={[]}
			onToggle={() => {
				if (!isSelected) field.onChange(name);
			}}
		/>
	);
}
