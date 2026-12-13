import { normalizeSavedModules } from "@/constants/module-options";
import type { ConfigStructure } from "@/types/config";
import type { GeneratorFormInputType } from "@/types/form";

/** Form values of a saved config; configs without a NestJS version were saved before NestJS 12 support */
export function configToForm(data: ConfigStructure): GeneratorFormInputType {
	return {
		nestVersion: data.nestVersion ?? "11",
		moduleFormat: data.moduleFormat ?? "cjs",
		mainType: data.mainType,
		projectName: data.packageJson.name,
		projectDescription: data.packageJson.description,
		nodeVersion: data.packageJson.nodeVersion,
		packageManager: data.packageManager,
		...normalizeSavedModules(data.modules, data.moduleOptions),
		extras: data.extras,
		linterFormatter: data.linterFormatter,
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
