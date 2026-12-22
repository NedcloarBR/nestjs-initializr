import { resolveModuleOptions } from "@/constants/module-options";
import type { ConfigStructure } from "@/types/config";
import type { GeneratorFormDataType } from "@/types/form";

/** Request body for the generator, also the format of saved configs */
export function formToConfig(values: GeneratorFormDataType): ConfigStructure {
	return {
		mainType: values.mainType,
		nestVersion: values.nestVersion,
		moduleFormat: values.moduleFormat,
		packageJson: {
			name: values.projectName,
			description: values.projectDescription,
			nodeVersion: values.nodeVersion
		},
		packageManager: values.packageManager,
		modules: values.modules,
		moduleOptions: resolveModuleOptions(values.modules, values.moduleOptions, values),
		extras: values.extras,
		linterFormatter: values.linterFormatter,
		// The generator takes an absent logger for the plain one of NestJS
		logger: values.logger ?? undefined,
		validator: values.validator,
		architecture: values.architecture,
		docker: values.docker,
		testRunner: values.testRunner,
		extraPackages: values.extraPackages.map((pkg) => ({ name: pkg.name, version: pkg.version, dev: pkg.dev }))
	} as ConfigStructure;
}
