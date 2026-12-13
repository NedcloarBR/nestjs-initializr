import type { GeneratedFile } from "../../../common/interfaces/index.js";

export const INSTRUMENTATIONS_STATE = "instrumentation:files";
export const INSTRUMENTATION_DIR = "src/instrumentation";

const LOAD_FLAG = "--import ./dist/instrumentation/index.js";

/** What node loads, in order, before NestJS: the libraries are patched while they are imported */
export const INSTRUMENTATION_ORDER = ["opentelemetry", "sentry"] as const;

/** `src/instrumentation/<name>.ts`, loaded before main.ts (see BasePlugin.addInstrumentation) */
export interface Instrumentation {
	name: (typeof INSTRUMENTATION_ORDER)[number];
	content: string;
}

const environmentFile: GeneratedFile = {
	name: "environment.ts",
	path: INSTRUMENTATION_DIR,
	content: `
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";

// Runs before the application reads .env; variables already set win over the file
if (existsSync(".env")) loadEnvFile(".env");
`.trim()
};

/** The folder node loads with `--import`; none without instrumentations */
export function instrumentationFiles(instrumentations: readonly Instrumentation[]): GeneratedFile[] {
	if (instrumentations.length === 0) return [];
	const ordered = INSTRUMENTATION_ORDER.flatMap((name) => instrumentations.find((item) => item.name === name) ?? []);
	const imports = ["environment", ...ordered.map(({ name }) => name)].map((name) => `import "./${name}";`);

	return [
		environmentFile,
		...ordered.map(({ name, content }) => ({
			name: `${name}.ts`,
			path: INSTRUMENTATION_DIR,
			content: `${content.trim()}\n`
		})),
		{
			name: "index.ts",
			path: INSTRUMENTATION_DIR,
			content: `// The scripts and the Dockerfile load this file with \`node --import\`: the libraries are patched while they are imported\n${imports.join("\n")}\n`
		}
	];
}

/** Arguments of node in the container */
export const INSTRUMENTATION_NODE_ARGS = LOAD_FLAG.split(" ");
