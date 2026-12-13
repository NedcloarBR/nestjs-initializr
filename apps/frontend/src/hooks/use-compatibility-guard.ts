import { useTranslations } from "next-intl";
import { useEffect } from "react";
import type { UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { hasAvailableChoices } from "@/constants/module-options";
import { getModuleTitle, type ModuleName } from "@/constants/modules";
import {
	type CompatibilitySelection,
	defaultNestVersion,
	isJestSupported,
	isModuleSupported,
	mainTypeNestVersions,
	supportedNodeVersions
} from "@/constants/nest-versions";
import type { GeneratorFormDataType, GeneratorFormInputType } from "@/types/form";

const fallbackNodeVersion = "22";

/**
 * Keeps the form on a combination the backend accepts whenever the NestJS version,
 * module format, Node.js version, platform or Docker changes, and says what it had to change.
 */
export function useCompatibilityGuard(form: UseFormReturn<GeneratorFormInputType, unknown, GeneratorFormDataType>) {
	const t = useTranslations("Generator.Compatibility");
	const [
		nestVersion = defaultNestVersion,
		moduleFormat = "cjs",
		nodeVersion = fallbackNodeVersion,
		mainType = "fastify",
		testRunner,
		modules = [],
		docker = false
	] = form.watch(["nestVersion", "moduleFormat", "nodeVersion", "mainType", "testRunner", "modules", "docker"]);

	useEffect(() => {
		const options = { shouldValidate: true, shouldDirty: true };

		if (nestVersion !== "12" && moduleFormat === "esm") {
			form.setValue("moduleFormat", "cjs", options);
			toast.info(t("moduleFormat"));
			return;
		}

		if (!mainTypeNestVersions[mainType].includes(nestVersion)) {
			form.setValue("mainType", "fastify", options);
			toast.info(t("mainType"));
			return;
		}

		if (!supportedNodeVersions[nestVersion].includes(nodeVersion)) {
			form.setValue("nodeVersion", fallbackNodeVersion, options);
			toast.info(t("nodeVersion", { nodeVersion: fallbackNodeVersion }));
			return;
		}

		const selection: CompatibilitySelection = { nestVersion, moduleFormat, nodeVersion, mainType };

		if (testRunner === "jest" && !isJestSupported(selection)) {
			form.setValue("testRunner", "vitest", options);
			toast.info(t("testRunner"));
		}

		const supportedModules = modules.filter(
			(name) =>
				isModuleSupported(name as ModuleName, selection) && hasAvailableChoices(name, { docker, mainType, nodeVersion })
		);
		if (supportedModules.length !== modules.length) {
			form.setValue("modules", supportedModules, options);
			const removed = modules.filter((name) => !supportedModules.includes(name));
			toast.info(t("modules", { modules: removed.map(getModuleTitle).join(", ") }));
		}
	}, [form, nestVersion, moduleFormat, nodeVersion, mainType, testRunner, modules, docker, t]);
}
