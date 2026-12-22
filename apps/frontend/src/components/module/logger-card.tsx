import { useTranslations } from "next-intl";
import { useController, useFormContext, useWatch } from "react-hook-form";
import { isLoggerSupported, type Logger, loggerNodeVersions, loggerOptionsKey } from "@/constants/loggers";
import { useModuleOptions } from "@/hooks/use-module-options";
import { SelectableCard } from "./selectable-card";

interface Props {
	title: string;
	name: Logger;
	description: string;
	iconType: "svg" | "png";
}

/** Only one logger is used at a time, so choosing another one replaces it and keeps its options, which are the same */
export function LoggerCard({ title, name, description, iconType }: Props) {
	const t = useTranslations("Generator.Modules");
	const { control } = useFormContext();
	const { field } = useController({ name: "logger", control });
	const nodeVersion: string = useWatch({ control, name: "nodeVersion" });
	const isSelected = field.value === name;
	const { summary, action, dialog, open } = useModuleOptions(loggerOptionsKey, title, isSelected);
	const isSupported = isLoggerSupported(name, nodeVersion);

	function toggleLogger() {
		const isFirstChoice = !field.value;
		field.onChange(isSelected ? null : name);
		if (isFirstChoice) open();
	}

	return (
		<>
			<SelectableCard
				id={`module-${name}`}
				title={title}
				description={description}
				icon={{ name, iconType, subfolder: "logger" }}
				isSelected={isSelected}
				disabledReasons={
					isSupported ? [] : [t("nodeVersionUnsupported", { versions: loggerNodeVersions[name]?.join(t("or")) ?? "" })]
				}
				onToggle={toggleLogger}
				summary={summary}
				action={action}
			/>
			{dialog}
		</>
	);
}
