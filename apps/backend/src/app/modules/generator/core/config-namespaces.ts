/** A `src/config/<name>.config.ts` of the generated project (see BasePlugin.addConfigNamespace) */
export interface ConfigNamespace {
	/** kebab-case: "database" becomes `databaseConfig`, `DatabaseConfig` and `DatabaseEnvironment` */
	name: string;
	/** Decorators the environment class imports from class-validator */
	validators: string[];
	/** Members of the environment class, with their validators */
	environment: string;
	/** Properties the config returns, read from the validated `env` */
	config: string;
	/** Declarations the file exports before the environment class */
	declarations?: string;
	/** Other imports of the file, such as the constants of the module the namespace configures */
	imports?: string[];
}

export const CONFIG_NAMESPACES_STATE = "config:namespaces";

export function configNames(name: string) {
	const pascal = name.replace(/(?:^|-)(\w)/g, (_match, letter: string) => letter.toUpperCase());
	return {
		file: `${name}.config`,
		constant: `${pascal.charAt(0).toLowerCase()}${pascal.slice(1)}Config`,
		type: `${pascal}Config`,
		environment: `${pascal}Environment`
	};
}

/** Where `defineConfig`/`defineEnv` come from: the toolkit when the project has it, a generated helper otherwise */
export const TOOLKIT_CONFIG_SOURCE = "@nedcloarbr/nestjs-toolkit";
export const LOCAL_CONFIG_SOURCE = "./define-config";

export function configNamespaceTemplate(namespace: ConfigNamespace, source: string) {
	const { file, constant, type, environment } = configNames(namespace.name);
	const imports = [
		`import { ${[...namespace.validators].sort().join(", ")} } from "class-validator";`,
		`import { defineConfig, type InferConfig } from "${source}";`
	];
	if (source === TOOLKIT_CONFIG_SOURCE) imports.reverse();
	imports.push(...(namespace.imports ?? []));

	return {
		name: `${file}.ts`,
		path: "src/config",
		content: `
${imports.join("\n")}

${namespace.declarations ? `${namespace.declarations.trim()}\n\n` : ""}export class ${environment} {
${namespace.environment.trim().replace(/^/, "  ")}
}

export const ${constant} = defineConfig("${file}.ts", ${environment}, (env) => ({
${namespace.config.trim().replace(/^/, "  ")}
}));

export type ${type} = InferConfig<typeof ${constant}>;
`.trim()
	};
}
