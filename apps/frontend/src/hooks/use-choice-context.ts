import { useFormContext, useWatch } from "react-hook-form";
import type { ChoiceContext } from "@/constants/module-options";

/** Project settings that decide which module option choices are available */
export function useChoiceContext(): ChoiceContext {
	const { control } = useFormContext();
	const [docker, mainType, nodeVersion, modules, logger, moduleOptions] = useWatch({
		control,
		name: ["docker", "mainType", "nodeVersion", "modules", "logger", "moduleOptions"]
	});
	return { docker: Boolean(docker), mainType, nodeVersion, modules, logger, moduleOptions };
}
