import { useEffect } from "react";
import type { UseFormReturn } from "react-hook-form";
import type { ModuleName } from "@/constants/modules";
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
 * module format, Node.js version or platform changes.
 */
export function useCompatibilityGuard(form: UseFormReturn<GeneratorFormInputType, unknown, GeneratorFormDataType>) {
	const [
		nestVersion = defaultNestVersion,
		moduleFormat = "cjs",
		nodeVersion = fallbackNodeVersion,
		mainType = "fastify",
		testRunner,
		modules = []
	] = form.watch(["nestVersion", "moduleFormat", "nodeVersion", "mainType", "testRunner", "modules"]);

	useEffect(() => {
		const options = { shouldValidate: true, shouldDirty: true };

		if (nestVersion !== "12" && moduleFormat === "esm") {
			form.setValue("moduleFormat", "cjs", options);
			return;
		}

		if (!mainTypeNestVersions[mainType].includes(nestVersion)) {
			form.setValue("mainType", "fastify", options);
			return;
		}

		if (!supportedNodeVersions[nestVersion].includes(nodeVersion)) {
			form.setValue("nodeVersion", fallbackNodeVersion, options);
			return;
		}

		const selection: CompatibilitySelection = { nestVersion, moduleFormat, nodeVersion, mainType };

		if (testRunner === "jest" && !isJestSupported(selection)) {
			form.setValue("testRunner", "vitest", options);
		}

		const supportedModules = modules.filter((name) => isModuleSupported(name as ModuleName, selection));
		if (supportedModules.length !== modules.length) {
			form.setValue("modules", supportedModules, options);
		}
	}, [form, nestVersion, moduleFormat, nodeVersion, mainType, testRunner, modules]);
}
