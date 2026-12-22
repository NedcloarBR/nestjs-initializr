import { defaultArchitecture } from "@/constants/architectures";
import { moveLegacyLogger } from "@/constants/loggers";
import { normalizeSavedModules } from "@/constants/module-options";
import type { NodeVersion } from "@/constants/node-versions";
import { defaultValidator } from "@/constants/validators";
import type { ConfigStructure } from "@/types/config";
import type { GeneratorFormInputType } from "@/types/form";

/** Releases that are no longer offered, by the LTS that followed them */
const nextLts: Record<string, NodeVersion> = { "21": "22", "23": "24" };

/** Form values of a saved config; configs without a NestJS version were saved before NestJS 12 support */
export function configToForm(data: ConfigStructure): GeneratorFormInputType {
	const { modules, logger } = moveLegacyLogger(data);
	return {
		nestVersion: data.nestVersion ?? "11",
		moduleFormat: data.moduleFormat ?? "cjs",
		mainType: data.mainType,
		projectName: data.packageJson.name,
		projectDescription: data.packageJson.description,
		nodeVersion: nextLts[data.packageJson.nodeVersion] ?? data.packageJson.nodeVersion,
		packageManager: data.packageManager,
		...normalizeSavedModules(modules, data.moduleOptions),
		extras: data.extras,
		linterFormatter: data.linterFormatter,
		logger,
		validator: data.validator ?? defaultValidator,
		architecture: data.architecture ?? defaultArchitecture,
		docker: data.docker,
		testRunner: data.testRunner,
		// Saved configs only keep name, version and dev; the form also needs the links
		extraPackages: (data.extraPackages ?? []).map(({ name, version, dev }) => ({
			name,
			version,
			dev,
			links: { npm: `https://www.npmjs.com/package/${name}` }
		}))
	};
}
