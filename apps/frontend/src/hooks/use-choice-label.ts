import { useTranslations } from "next-intl";
import type { ModuleOption, ModuleOptionChoice } from "@/constants/module-options";

/** Name of a choice in the language of the site; product names, such as Redis, are the same in all of them */
export function useChoiceLabel() {
	const t = useTranslations("Generator.ModuleOptions.options");
	return (option: ModuleOption, { value, label }: ModuleOptionChoice): string => {
		const key = `${option.name}.names.${value.replaceAll(".", "-")}`;
		return t.has(key) ? t(key) : label;
	};
}
