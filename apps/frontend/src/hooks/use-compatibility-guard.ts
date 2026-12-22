import { useTranslations } from "next-intl";
import { useEffect } from "react";
import type { UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { fallbackLogger, isLoggerSupported, loggerTitles } from "@/constants/loggers";
import { hasAvailableChoices } from "@/constants/module-options";
import { getModuleTitle, type ModuleName, missingRequirements } from "@/constants/modules";
import {
	type CompatibilitySelection,
	defaultNestVersion,
	isJestSupported,
	isModuleSupported,
	mainTypeNestVersions
} from "@/constants/nest-versions";
import { defaultNodeVersion } from "@/constants/node-versions";
import { defaultValidator, isValidatorSupported, validatorTitles } from "@/constants/validators";
import type { GeneratorFormDataType, GeneratorFormInputType } from "@/types/form";

type Translate = ReturnType<typeof useTranslations<"Generator.Compatibility">>;

interface Choices {
	selection: CompatibilitySelection;
	testRunner: GeneratorFormInputType["testRunner"];
	logger: GeneratorFormInputType["logger"];
	validator: GeneratorFormInputType["validator"];
}

/** Test runner, validator and logger that the new versions do not run give way to one that they do */
function replaceUnsupportedChoices(
	form: UseFormReturn<GeneratorFormInputType, unknown, GeneratorFormDataType>,
	{ selection, testRunner, logger, validator }: Choices,
	t: Translate
): string[] {
	const options = { shouldValidate: true, shouldDirty: true };
	const messages: string[] = [];
	if (testRunner === "jest" && !isJestSupported(selection)) {
		form.setValue("testRunner", "vitest", options);
		messages.push(t("testRunner"));
	}
	if (validator && !isValidatorSupported(validator, selection.nestVersion)) {
		form.setValue("validator", defaultValidator, options);
		messages.push(t("validator", { from: validatorTitles[validator] }));
	}
	if (logger && !isLoggerSupported(logger, selection.nodeVersion)) {
		form.setValue("logger", fallbackLogger, options);
		messages.push(t("logger", { from: loggerTitles[logger], to: loggerTitles[fallbackLogger] }));
	}
	return messages;
}

/**
 * Keeps the form on a combination the backend accepts whenever the NestJS version,
 * module format, Node.js version, platform or Docker changes, and says what it had to change.
 */
export function useCompatibilityGuard(form: UseFormReturn<GeneratorFormInputType, unknown, GeneratorFormDataType>) {
	const t = useTranslations("Generator.Compatibility");
	const [
		nestVersion = defaultNestVersion,
		moduleFormat = "cjs",
		nodeVersion = defaultNodeVersion,
		mainType = "fastify",
		testRunner,
		logger,
		validator,
		modules = [],
		docker = false
	] = form.watch([
		"nestVersion",
		"moduleFormat",
		"nodeVersion",
		"mainType",
		"testRunner",
		"logger",
		"validator",
		"modules",
		"docker"
	]);

	useEffect(() => {
		const options = { shouldValidate: true, shouldDirty: true };
		const notify = (description: string) => toast.info(t("adjusted"), { description });

		if (nestVersion !== "12" && moduleFormat === "esm") {
			form.setValue("moduleFormat", "cjs", options);
			notify(t("moduleFormat"));
			return;
		}

		if (!mainTypeNestVersions[mainType].includes(nestVersion)) {
			form.setValue("mainType", "fastify", options);
			notify(t("mainType"));
			return;
		}

		const selection: CompatibilitySelection = { nestVersion, moduleFormat, nodeVersion, mainType };

		for (const message of replaceUnsupportedChoices(form, { selection, testRunner, logger, validator }, t)) {
			notify(message);
		}

		const supportedModules = modules.filter(
			(name) =>
				isModuleSupported(name as ModuleName, selection) && hasAvailableChoices(name, { docker, mainType, nodeVersion })
		);
		if (supportedModules.length !== modules.length) {
			form.setValue("modules", supportedModules, options);
			const removed = modules.filter((name) => !supportedModules.includes(name));
			notify(t("modules", { modules: removed.map(getModuleTitle).join(", ") }));
			return;
		}

		const satisfiedModules = modules.filter((name) => missingRequirements(name, modules).length === 0);
		if (satisfiedModules.length !== modules.length) {
			form.setValue("modules", satisfiedModules, options);
			const removed = modules.filter((name) => !satisfiedModules.includes(name));
			const required = [...new Set(removed.flatMap((name) => missingRequirements(name, modules)))];
			notify(
				t("requirements", {
					modules: removed.map(getModuleTitle).join(", "),
					required: required.map(getModuleTitle).join(", ")
				})
			);
		}
	}, [form, nestVersion, moduleFormat, nodeVersion, mainType, testRunner, logger, validator, modules, docker, t]);
}
