import { useTranslations } from "next-intl";
import { useController, useFormContext } from "react-hook-form";
import { SelectableCard } from "./selectable-card";

export function DockerCard() {
	const t = useTranslations("Generator.Docker");
	const { control } = useFormContext();
	const { field } = useController({
		name: "docker",
		control
	});

	return (
		<SelectableCard
			id="module-docker"
			title="Docker"
			description={t("description")}
			icon={{ name: "docker", iconType: "svg" }}
			isSelected={Boolean(field.value)}
			onToggle={() => field.onChange(!field.value)}
		/>
	);
}
