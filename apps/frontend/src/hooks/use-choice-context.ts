import { useFormContext, useWatch } from "react-hook-form";
import type { ChoiceContext } from "@/constants/module-options";

/** Project settings that decide which module option choices are available */
export function useChoiceContext(): ChoiceContext {
	const { control } = useFormContext();
	const [docker, mainType, nodeVersion] = useWatch({ control, name: ["docker", "mainType", "nodeVersion"] });
	return { docker: Boolean(docker), mainType, nodeVersion };
}
