import type { ModuleName } from "@/constants/modules";

export type ModuleType = {
	title: string;
	name: ModuleName;
	descriptionKey: string;
	iconType: "svg" | "png";
	category: ModuleCategory;
};

/** In the order the categories are listed */
export enum ModuleCategory {
	CONFIG = "config",
	DATABASE = "database",
	INFRA = "infra",
	DOCUMENTATION = "documentation",
	UTILITY = "utility",
	INTEGRATIONS = "integrations",
	LOGGER = "logger",
	VALIDATION = "validation",
	ARCHITECTURE = "architecture",
	LINTER_FORMATTER = "linter-formatter",
	TEST_RUNNER = "test-runner"
}
