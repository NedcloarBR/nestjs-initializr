import type { StaticTemplate } from "../../../../../../types/index.js";
import {
	type ConfigNamespace,
	configNames,
	LOCAL_CONFIG_SOURCE,
	TOOLKIT_CONFIG_SOURCE
} from "../../../core/config-namespaces.js";

export const appConfigNamespace: ConfigNamespace = {
	name: "app",
	validators: ["IsEnum", "IsOptional", "IsPort", "IsString"],
	declarations: `
export enum NodeEnvironment {
  DEVELOPMENT = "development",
  PRODUCTION = "production",
  TEST = "test"
}
`,
	environment: `
  @IsOptional()
  @IsEnum(NodeEnvironment)
  public NODE_ENV?: NodeEnvironment;

  @IsPort()
  public PORT!: string;

  @IsString()
  public GLOBAL_PREFIX!: string;
`,
	config: `
  nodeEnv: env.NODE_ENV ?? NodeEnvironment.DEVELOPMENT,
  isProduction: env.NODE_ENV === NodeEnvironment.PRODUCTION,
  port: Number(env.PORT),
  prefix: env.GLOBAL_PREFIX
`
};

/** `defineConfig`/`defineEnv` of the toolkit for Standard Schema libraries (zod, valibot, arktype) */
export const defineStandardConfigTemplate: StaticTemplate = {
	name: "define-config.ts",
	path: "src/config",
	content: `
import { type ConfigObject, registerAs } from "@nestjs/config";

/** What zod, valibot and arktype schemas have in common: the Standard Schema interface */
interface EnvSchema<TEnv> {
  readonly "~standard": {
    readonly validate: (value: unknown) => EnvResult<TEnv> | Promise<EnvResult<TEnv>>;
    readonly types?: { readonly input: unknown; readonly output: TEnv };
  };
}

type EnvResult<TEnv> =
  | { readonly value: TEnv; readonly issues?: undefined }
  | { readonly issues: readonly { message: string; path?: readonly (PropertyKey | { key: PropertyKey })[] }[] };

interface ConfigBinding<TEnv = unknown> {
  namespace: string;
  schema: EnvSchema<TEnv>;
  env?: TEnv;
}

const bindings = new WeakMap<object, ConfigBinding>();

export type InferConfig<TFactory extends (...args: never[]) => unknown> = ReturnType<TFactory>;

function validate<TEnv>({ namespace, schema }: ConfigBinding<TEnv>, source: Record<string, unknown>) {
  const result = schema["~standard"].validate(source);
  if (result instanceof Promise) throw new Error(\`[\${namespace}] environment schemas must validate synchronously\`);
  // Checks the success branch even without strictNullChecks, which NestJS turns off
  if ("value" in result) return { env: result.value, errors: [] };
  const errors = result.issues.map(({ message, path = [] }) => {
    const key = path.map((segment) => String(typeof segment === "object" ? segment.key : segment)).join(".");
    return \`[\${namespace}] \${key ? \`\${key}: \` : ""}\${message}\`;
  });
  return { env: undefined, errors };
}

function assertValid(errors: string[]): void {
  if (errors.length > 0) throw new Error(\`Invalid environment variables:\\n- \${errors.join("\\n- ")}\`);
}

/** Registers the config named after its file, built from the variables that \`schema\` validates */
export function defineConfig<TEnv, TConfig extends ConfigObject>(
  file: string,
  schema: EnvSchema<TEnv>,
  factory: (env: TEnv) => TConfig
) {
  const binding: ConfigBinding<TEnv> = { namespace: file.replace(/\\.config\\.ts$/, ""), schema };
  const config = registerAs(binding.namespace, (): TConfig => {
    if (binding.env) return factory(binding.env);
    const { env, errors } = validate(binding, process.env);
    assertValid(errors);
    return factory(env as TEnv);
  });
  bindings.set(config, binding as ConfigBinding);
  return config;
}

/** \`validate\` of ConfigModule.forRoot(): checks the variables of every config and reports all the problems at once */
export function defineEnv({ namespaces }: { namespaces: Record<string, object> }) {
  return (source: Record<string, unknown>): Record<string, unknown> => {
    const problems: string[] = [];
    for (const config of Object.values(namespaces)) {
      const binding = bindings.get(config);
      if (!binding) continue;
      const { env, errors } = validate(binding, source);
      binding.env = env;
      problems.push(...errors);
    }
    assertValid(problems);
    return source;
  };
}
`.trim()
};

/** Same `defineConfig`/`defineEnv` as the toolkit, for projects that do not install it */
export const defineConfigTemplate: StaticTemplate = {
	name: "define-config.ts",
	path: "src/config",
	content: `
import { type ConfigObject, registerAs } from "@nestjs/config";
import { type ClassConstructor, plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";

interface ConfigBinding<TEnv extends object = object> {
  namespace: string;
  schema: ClassConstructor<TEnv>;
  env?: TEnv;
}

const bindings = new WeakMap<object, ConfigBinding>();

export type InferConfig<TFactory extends (...args: never[]) => unknown> = ReturnType<TFactory>;

function validate<TEnv extends object>({ namespace, schema }: ConfigBinding<TEnv>, source: Record<string, unknown>) {
  const env = plainToInstance(schema, source, { enableImplicitConversion: true });
  const errors = validateSync(env).flatMap(({ constraints = {} }) =>
    Object.values(constraints).map((message) => \`[\${namespace}] \${message}\`)
  );
  return { env, errors };
}

function assertValid(errors: string[]): void {
  if (errors.length > 0) throw new Error(\`Invalid environment variables:\\n- \${errors.join("\\n- ")}\`);
}

/** Registers the config named after its file, built from the variables that \`schema\` validates */
export function defineConfig<TEnv extends object, TConfig extends ConfigObject>(
  file: string,
  schema: ClassConstructor<TEnv>,
  factory: (env: TEnv) => TConfig
) {
  const binding: ConfigBinding<TEnv> = { namespace: file.replace(/\\.config\\.ts$/, ""), schema };
  const config = registerAs(binding.namespace, (): TConfig => {
    if (binding.env) return factory(binding.env);
    const { env, errors } = validate(binding, process.env);
    assertValid(errors);
    return factory(env);
  });
  bindings.set(config, binding);
  return config;
}

/** \`validate\` of ConfigModule.forRoot(): checks the variables of every config and reports all the problems at once */
export function defineEnv({ namespaces }: { namespaces: Record<string, object> }) {
  return (source: Record<string, unknown>): Record<string, unknown> => {
    const problems: string[] = [];
    for (const config of Object.values(namespaces)) {
      const binding = bindings.get(config);
      if (!binding) continue;
      const { env, errors } = validate(binding, source);
      binding.env = env;
      problems.push(...errors);
    }
    assertValid(problems);
    return source;
  };
}
`.trim()
};

export function configIndexTemplate(namespaces: readonly string[], source: string): StaticTemplate {
	const configs = [...namespaces].sort().map((name) => ({ name, ...configNames(name) }));
	const fromToolkit = source === TOOLKIT_CONFIG_SOURCE;
	const helpers = `import { defineEnv${fromToolkit ? ", type InferAppConfig" : ""} } from "${source}";`;
	const imports = configs.map(({ constant, file }) => `import { ${constant} } from "./${file}";`);
	const entries = configs.map(({ name, constant }) => `  ${name.includes("-") ? `"${name}"` : name}: ${constant}`);
	const exported: Record<string, string[]> = { app: ["NodeEnvironment"] };

	return {
		name: "index.ts",
		path: "src/config",
		content: `
${(source === LOCAL_CONFIG_SOURCE ? [...imports, helpers] : [helpers, ...imports]).join("\n")}

const namespaces = {
${entries.join(",\n")}
};

export const configLoad = Object.values(namespaces);
export const configValidate = defineEnv({ namespaces });
${fromToolkit ? "\nexport type AppEnv = InferAppConfig<typeof configValidate>;\n" : ""}
${configs
	.map(
		({ name, type, constant, file }) =>
			`export { ${[`type ${type}`, constant, ...(exported[name] ?? [])].join(", ")} } from "./${file}";`
	)
	.join("\n")}
`.trim()
	};
}

/** Applied to AppModule; the module itself is added to the `imports` array through the plugin constants */
export const configAppModuleUpdates = {
	import: {
		replacer: 'import { Module } from "@nestjs/common";',
		content: `import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { configLoad, configValidate } from "@/config";`
	},
	module: `ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: configLoad,
      validate: configValidate
    })`
};
