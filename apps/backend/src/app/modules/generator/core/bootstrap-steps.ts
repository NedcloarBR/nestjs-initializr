import type { GeneratedFile } from "../../../common/interfaces/index.js";
import { type MainType, PLATFORM_ADAPTERS } from "../../../constants/platforms.js";

export const BOOTSTRAP_STEPS_STATE = "bootstrap:steps";
export const BOOTSTRAP_DIR = "src/bootstrap";

/**
 * Where each step runs in main.ts, so the result does not depend on the order the plugins ran in.
 * Security comes before anything that registers routes; microservices start right before listen
 */
export const BOOTSTRAP_ORDER = {
	helpers: 0,
	logger: 10,
	shutdown: 20,
	security: 30,
	compression: 40,
	validation: 50,
	websockets: 60,
	docs: 70,
	microservices: 80
} as const;

/** What a plugin runs in main.ts (see BasePlugin.addBootstrapStep); main.ts has `app`, `globalPrefix`, `port` and, with the config module, `config` */
export interface BootstrapStep {
	order: (typeof BOOTSTRAP_ORDER)[keyof typeof BOOTSTRAP_ORDER];
	/** `src/bootstrap/<name>` with the setup functions, exported from `src/bootstrap/index.ts` */
	file?: { name: string; exports: string[]; content: string };
	/** Imports of main.ts besides `./bootstrap` */
	imports?: string[];
	/** Statements of main.ts; none when the step only sets createOptions */
	call?: string;
	/** Options of NestFactory.create, like `bufferLogs: true` */
	createOptions?: string[];
	/** Runs before the app exists, like registering helpers */
	beforeCreate?: boolean;
}

interface MainOptions {
	mainType: MainType;
	withConfig: boolean;
	steps: readonly BootstrapStep[];
}

const indent = (code: string) =>
	code
		.split("\n")
		.map((line) => (line ? `  ${line}` : line))
		.join("\n");

export function mainTemplate({ mainType, withConfig, steps }: MainOptions): GeneratedFile {
	const { adapter, application } = PLATFORM_ADAPTERS[mainType];
	const ordered = [...steps].sort((a, b) => a.order - b.order);
	const setupNames = ordered.flatMap((step) => step.file?.exports ?? []);
	const createOptions = ordered.flatMap((step) => step.createOptions ?? []);
	const before = ordered.flatMap((step) => (step.beforeCreate && step.call ? [indent(step.call)] : []));
	const after = ordered.flatMap((step) => (!step.beforeCreate && step.call ? [indent(step.call)] : []));

	const imports = [
		'import { Logger } from "@nestjs/common";',
		'import { NestFactory } from "@nestjs/core";',
		`import { ${adapter}, type ${application} } from "@nestjs/platform-${mainType}";`,
		...new Set(ordered.flatMap((step) => step.imports ?? [])),
		'import { AppModule } from "./app/app.module";',
		...(setupNames.length > 0 ? [`import { ${setupNames.join(", ")} } from "./bootstrap";`] : []),
		...(withConfig ? ['import { type AppConfig, appConfig } from "./config";'] : [])
	];

	const create = `const app = await NestFactory.create<${application}>(AppModule, new ${adapter}()${
		createOptions.length > 0 ? `, { ${createOptions.join(", ")} }` : ""
	});`;
	const settings = withConfig
		? [
				"const config = app.get<AppConfig>(appConfig.KEY);",
				"const globalPrefix = config.prefix;",
				"const port = config.port;"
			]
		: ['const globalPrefix = "api";', "const port = 4404;"];

	const body = [
		...(before.length > 0 ? [before.join("\n")] : []),
		indent([create, ...settings, "app.setGlobalPrefix(globalPrefix);"].join("\n")),
		...(after.length > 0 ? [after.join("\n")] : []),
		indent(
			// biome-ignore lint/suspicious/noTemplateCurlyInString: template literal of the generated main.ts
			'await app.listen(port, "0.0.0.0");\nLogger.log(`Application is running on: http://localhost:${port}/${globalPrefix}`, "Bootstrap");'
		)
	];

	return {
		name: "main.ts",
		path: "src",
		content: `${imports.join("\n")}\n\nasync function bootstrap(): Promise<void> {\n${body.join("\n\n")}\n}\n\nvoid bootstrap();\n`
	};
}

/** The setup files and the index main.ts imports them from */
export function bootstrapFiles(steps: readonly BootstrapStep[]): GeneratedFile[] {
	const files = [...new Map(steps.flatMap((step) => (step.file ? [[step.file.name, step.file]] : []))).values()].sort(
		(a, b) => a.name.localeCompare(b.name)
	);
	if (files.length === 0) return [];

	const index = files
		.map(({ name, exports }) => `export { ${exports.join(", ")} } from "./${name.replace(/\.ts$/, "")}";`)
		.join("\n");
	return [
		...files.map(({ name, content }) => ({ name, path: BOOTSTRAP_DIR, content })),
		{ name: "index.ts", path: BOOTSTRAP_DIR, content: `${index}\n` }
	];
}

/** Every project: a deploy (SIGTERM) lets the modules close their connections and finish what they were doing */
export function gracefulShutdownStep(mainType: MainType): BootstrapStep {
	const { application } = PLATFORM_ADAPTERS[mainType];
	return {
		order: BOOTSTRAP_ORDER.shutdown,
		file: {
			name: "graceful-shutdown.ts",
			exports: ["gracefulShutdown"],
			content: `
import { Logger } from "@nestjs/common";
import type { ${application} } from "@nestjs/platform-${mainType}";

export function gracefulShutdown(app: ${application}): void {
  app.enableShutdownHooks();
  Logger.verbose("Graceful shutdown enabled", "Bootstrap");
}
`.trim()
		},
		call: "gracefulShutdown(app);"
	};
}
