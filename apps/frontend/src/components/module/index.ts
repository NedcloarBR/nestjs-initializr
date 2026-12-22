import { ArchitectureCard } from "./architecture-card";
import { DockerCard } from "./docker-card";
import { LinterFormatterCard } from "./linter-formatter-card";
import { LoggerCard } from "./logger-card";
import { ModuleCard } from "./module-card";
import { ModulesList } from "./module-list";
import { TestRunnerCard } from "./test-runner-card";
import { ValidatorCard } from "./validator-card";

export const Module = {
	Card: ModuleCard,
	List: ModulesList,
	Docker: DockerCard,
	LinterFormatter: LinterFormatterCard,
	Logger: LoggerCard,
	Validator: ValidatorCard,
	Architecture: ArchitectureCard,
	TestRunner: TestRunnerCard
};
