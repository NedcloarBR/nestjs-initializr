import type { Script } from "../../../common/interfaces/index.js";
import type { RunScript } from "./database-scripts.js";

const RUN_SCRIPTS: Record<string, string> = {
	start: "development",
	"start:dev": "watch mode",
	"start:prod": "production mode",
	repl: "a prompt with the providers of the application, without its HTTP server"
};

const DOCKER_SCRIPTS: Record<string, string> = {
	"docker:up": "build and start the app and its services in the background",
	"docker:dev": "the same with the app in watch mode, synced with src (Ctrl+C stops it)",
	"docker:logs": "follow the logs of the app",
	"docker:shell": "a shell inside the container of the app",
	"docker:repl": "the REPL inside the container of the app, like artisan tinker",
	"docker:down": "stop and remove the containers (the volumes stay)"
};

const TEST_SCRIPTS: Record<string, string> = {
	test: "unit tests",
	"test:int": "integration tests",
	"test:e2e": "e2e tests",
	"test:watch": "run the tests again on every change",
	"test:coverage": "test coverage"
};

const block = (lines: string[]) => `\`\`\`bash\n${lines.join("\n\n")}\n\`\`\``;

const described = (scripts: readonly Script[], descriptions: Record<string, string>, run: RunScript) =>
	Object.entries(descriptions)
		.filter(([name]) => scripts.some((script) => script.name === name))
		.map(([name, description]) => `# ${description}\n$ ${run(name)}`);

/** Setup, run and test commands of the README, with the package manager and only the scripts the project has */
export function readmeCommands(
	scripts: readonly Script[],
	{ install, run, extra }: { install: string; run: RunScript; extra: string }
): string {
	const tests = described(scripts, TEST_SCRIPTS, run);
	const docker = described(scripts, DOCKER_SCRIPTS, run);
	return [
		`## Project setup\n\n${block([`$ ${install}`])}`,
		`## Compile and run the project\n\n${block(described(scripts, RUN_SCRIPTS, run))}`,
		...(docker.length > 0 ? [`## Docker\n\n${block(docker)}`] : []),
		extra.trim(),
		...(tests.length > 0 ? [`## Run tests\n\n${block(tests)}`] : [])
	]
		.filter(Boolean)
		.join("\n\n");
}
