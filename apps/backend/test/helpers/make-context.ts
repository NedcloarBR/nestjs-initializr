import type { GeneratorContext } from "../../src/app/common/interfaces/index.js";
import { createContext } from "../../src/app/common/interfaces/index.js";

export function makeContext(overrides: Partial<GeneratorContext["metadata"]> = {}): GeneratorContext {
	return createContext("test-id", {
		mainType: "fastify",
		packageManager: "yarn",
		packageJson: {
			name: "my-app",
			nodeVersion: "20"
		},
		modules: [],
		extras: [],
		...overrides
	} as GeneratorContext["metadata"]);
}
