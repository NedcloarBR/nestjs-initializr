import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { NodeVersion } from "../../../../../constants/nest-versions.js";
import { COMPOSE_FILE, type ComposeService } from "../../../core/docker-contributions.js";
import type { UsageNote } from "../../../core/usage-notes.js";

export const DEVCONTAINER_DIR = ".devcontainer";
const DEVCONTAINER_COMPOSE = "compose.yml";
const WORKSPACE_SERVICE = "workspace";

type PackageManager = "npm" | "yarn" | "pnpm";
type LinterFormatter = "biome" | "eslint-prettier" | "oxlint-prettier";

/** The image comes with npm and Yarn 1, which hands over to the release in .yarn/releases; pnpm comes from corepack */
const INSTALL: Record<PackageManager, string> = {
	npm: "npm install",
	yarn: "yarn install",
	pnpm: "sudo corepack enable pnpm && pnpm install"
};

const LINTER_EXTENSIONS: Record<LinterFormatter, string[]> = {
	biome: ["biomejs.biome"],
	"eslint-prettier": ["dbaeumer.vscode-eslint", "esbenp.prettier-vscode"],
	"oxlint-prettier": ["oxc.oxc-vscode", "esbenp.prettier-vscode"]
};

const TEST_EXTENSIONS = { vitest: ["vitest.explorer"], jest: ["Orta.vscode-jest"] } as const;

export interface DevcontainerOptions {
	projectName: string;
	nodeVersion: NodeVersion;
	packageManager: PackageManager;
	linterFormatter?: LinterFormatter;
	testRunner?: "jest" | "vitest";
	prisma: boolean;
	/** Without Docker the container has only Node.js; with it, the services of docker-compose.yml run beside it */
	docker?: { services: readonly ComposeService[]; environment: readonly string[] };
}

const image = (nodeVersion: NodeVersion) => `mcr.microsoft.com/devcontainers/typescript-node:4-${nodeVersion}-trixie`;

function extensions({ linterFormatter, testRunner, prisma }: DevcontainerOptions): string[] {
	return [
		...(linterFormatter ? LINTER_EXTENSIONS[linterFormatter] : []),
		...(testRunner ? TEST_EXTENSIONS[testRunner] : []),
		...(prisma ? ["Prisma.prisma"] : [])
	];
}

/** devcontainer.json: the editor opens the project inside the container, with the extensions of its tools */
export function devcontainerTemplate(options: DevcontainerOptions): GeneratedFile {
	const workspaceFolder = `/workspaces/${options.projectName}`;
	const container = options.docker
		? {
				dockerComposeFile: [`../${COMPOSE_FILE}`, DEVCONTAINER_COMPOSE],
				service: WORKSPACE_SERVICE,
				runServices: [WORKSPACE_SERVICE, ...options.docker.services.map(({ name }) => name)],
				shutdownAction: "stopCompose",
				workspaceFolder
			}
		: // Mounted at /workspaces/<name of the local folder>, whatever it is
			{ image: image(options.nodeVersion) };
	const config = {
		name: options.projectName,
		...container,
		containerEnv: { COREPACK_ENABLE_DOWNLOAD_PROMPT: "0" },
		forwardPorts: [4404],
		postCreateCommand: INSTALL[options.packageManager],
		customizations: { vscode: { extensions: extensions(options) } }
	};
	return { name: "devcontainer.json", path: DEVCONTAINER_DIR, content: `${JSON.stringify(config, null, "\t")}\n` };
}

/**
 * The container of the editor, on top of docker-compose.yml: the same project, so the services and their volumes are
 * those of `docker compose up`, and the variables of the app point it at them instead of localhost
 */
export function devcontainerComposeTemplate(options: DevcontainerOptions): GeneratedFile | undefined {
	if (!options.docker) return undefined;
	const { services, environment } = options.docker;
	const dependsOn = services.flatMap(({ name }) => [`      ${name}:`, "        condition: service_healthy"]);
	const content = [
		"services:",
		`  ${WORKSPACE_SERVICE}:`,
		`    image: ${image(options.nodeVersion)}`,
		"    command: sleep infinity",
		"    volumes:",
		// Relative to the first compose file, the root of the project
		`      - .:/workspaces/${options.projectName}:cached`,
		...(environment.length > 0 ? ["    environment:", ...environment.map((variable) => `      - ${variable}`)] : []),
		...(dependsOn.length > 0 ? ["    depends_on:", ...dependsOn] : [])
	];
	return { name: DEVCONTAINER_COMPOSE, path: DEVCONTAINER_DIR, content: `${content.join("\n")}\n` };
}

export const DEVCONTAINER_USAGE: UsageNote = {
	title: "Dev Container",
	text: "Open the folder in VS Code and run **Dev Containers: Reopen in Container**: it installs the packages and, with Docker, starts the services of `docker-compose.yml` beside it, with the variables that point the app at them."
};
