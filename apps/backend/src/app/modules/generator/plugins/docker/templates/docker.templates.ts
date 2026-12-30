import {
	APP_DOCKER_DIR,
	APP_DOCKERFILE,
	APP_DOCKERIGNORE,
	COMPOSE_DEV_FILE,
	COMPOSE_FILE,
	COMPOSE_HARDENING,
	COMPOSE_LOGGING,
	type ComposeService,
	composeFile,
	type DockerContribution
} from "../../../core/docker-contributions.js";

type PackageManager = "npm" | "yarn" | "pnpm";

interface PackageManagerData {
	/** Files the install needs besides package.json */
	files: string[];
	install: string;
	build: string;
	/** Removes the development dependencies, without running scripts that need them; gets the install variables */
	prune: (environment: string) => string;
	/** Whether the Node.js image needs Corepack to run the version pinned in package.json */
	corepack?: boolean;
	/** Where it keeps downloaded packages: a BuildKit cache, so a build downloads only what changed */
	cache: string;
	/** Runs a script of package.json, in exec form */
	run: (script: string) => string[];
}

const packageManagers: Record<PackageManager, PackageManagerData> = {
	npm: {
		files: ["package-lock.json"],
		install: "npm ci",
		build: "npm run build",
		prune: () => "npm prune --omit=dev --ignore-scripts",
		cache: "/root/.npm",
		run: (script) => ["npm", "run", script]
	},
	yarn: {
		files: ["yarn.lock", ".yarnrc.yml"],
		install: "yarn install --immutable",
		build: "yarn build",
		// Yarn always runs the project's own scripts, and postinstall needs the dependencies it removes. The scripts of the
		// dependencies stay on: without them, native modules lose their binaries
		prune: (environment) =>
			[
				`node -e "const fs = require('node:fs'); const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8')); delete pkg.scripts; fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2))" \\`,
				`  && ${environment}yarn workspaces focus --production`
			].join("\n"),
		corepack: true,
		cache: "/root/.yarn/berry/cache",
		run: (script) => ["yarn", script]
	},
	pnpm: {
		files: ["pnpm-lock.yaml", "pnpm-workspace.yaml"],
		install: "pnpm install --frozen-lockfile",
		build: "pnpm build",
		prune: () => "CI=true pnpm prune --prod --ignore-scripts",
		corepack: true,
		cache: "/root/.local/share/pnpm/store",
		run: (script) => ["pnpm", script]
	}
};

const WORKDIR = "/usr/src/app";

const collect = <T>(
	contributions: readonly DockerContribution[],
	pick: (item: DockerContribution) => T[] | undefined
) => [...new Set(contributions.flatMap((item) => pick(item) ?? []))];

/** Containers more than one plugin needs, such as Redis, are declared by each of them */
export const uniqueServices = (contributions: readonly DockerContribution[]): ComposeService[] => [
	...new Map(contributions.flatMap(({ service }) => (service ? [[service.name, service] as const] : []))).values()
];

const lines = (...groups: (string | string[])[]) => groups.flat().join("\n");

export function createDockerfileTemplate(
	nodeVersion: string,
	packageManager: PackageManager,
	contributions: readonly DockerContribution[]
) {
	const { files, install, build, prune, corepack, cache, run } = packageManagers[packageManager];
	const installFiles = collect(contributions, (item) => item.installFiles);
	const installVariables = collect(contributions, ({ installEnvironment: variable }) => (variable ? [variable] : []));
	const installEnvironment = installVariables.map((variable) => `${variable} `).join("");
	const packages = collect(contributions, (item) => item.runtimePackages).sort();
	const setup = collect(contributions, (item) => item.runtimeSetup);
	const environment = collect(contributions, (item) => item.runtimeEnvironment);
	const runtimeFiles = collect(contributions, (item) => item.runtimeFiles);
	const dataFolders = collect(contributions, (item) => item.dataFolders).join(" ");
	const command = contributions.find((item) => item.command)?.command;
	const main = ["node", ...collect(contributions, (item) => item.nodeArguments), "dist/main"];
	const healthcheckPath = contributions.find((item) => item.healthcheckPath)?.healthcheckPath;

	const steps = [
		"# syntax=docker/dockerfile:1",
		lines(
			"# Stages: deps (the dependencies), development (docker-compose.dev.yml), build, and production (docker-compose.yml)",
			`FROM node:${nodeVersion} AS deps`,
			"",
			`WORKDIR ${WORKDIR}`
		),
		...(corepack ? [`RUN corepack enable ${packageManager}`] : []),
		lines(
			`COPY package.json ${files.join(" ")} ./`,
			installFiles.map((file) => `COPY ${file} ./${file}`)
		),
		`RUN --mount=type=cache,target=${cache} ${installEnvironment}${install}`,
		lines(
			"# Runs as root and writes dist: only for development, with the source synced by docker compose watch",
			"FROM deps AS development",
			"",
			"ENV NODE_ENV=development",
			"",
			"COPY . .",
			"",
			"EXPOSE 4404",
			"",
			`CMD ${JSON.stringify(run("start:dev")).replaceAll('","', '", "')}`
		),
		lines("FROM deps AS build", "", "COPY . .", "", `RUN ${build}`, `RUN ${prune(installEnvironment)}`),
		`FROM node:${nodeVersion}-slim AS production`,
		...(packages.length > 0
			? [
					lines(
						"RUN apt-get update \\",
						`  && apt-get install -y --no-install-recommends ${packages.join(" ")} \\`,
						"  && rm -rf /var/lib/apt/lists/*"
					)
				]
			: []),
		...setup.map((command) => `RUN ${command}`),
		lines(
			"# The app only needs node: without package managers there is less to exploit and to update",
			"RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \\",
			"  /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*"
		),
		lines(
			"ENV NODE_ENV=production",
			environment.map((variable) => `ENV ${variable}`)
		),
		lines(
			`WORKDIR ${WORKDIR}`,
			"",
			"# Owned by root, so the app cannot change its own code",
			["package.json", "node_modules", "dist", ...runtimeFiles].map(
				(file) => `COPY --from=build ${WORKDIR}/${file} ./${file}`
			)
		),
		...(dataFolders ? [`RUN mkdir -p ${dataFolders} && chown node:node ${dataFolders}`] : []),
		"USER node",
		"EXPOSE 4404",
		healthcheckPath
			? lines(
					"HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \\",
					`  CMD ["node", "-e", "fetch('http://127.0.0.1:4404/' + (process.env.GLOBAL_PREFIX ?? 'api') + '/${healthcheckPath}').then((res) => process.exit(res.ok ? 0 : 1), () => process.exit(1))"]`
				)
			: lines(
					"# Any answer counts, so it keeps working when the routes change",
					"HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \\",
					`  CMD ["node", "-e", "fetch('http://127.0.0.1:4404').then(() => process.exit(0), () => process.exit(1))"]`
				),
		`CMD ${JSON.stringify(command ? ["sh", "-c", `${command} && exec ${main.join(" ")}`] : main).replaceAll('","', '", "')}`
	];

	return { name: APP_DOCKERFILE, path: APP_DOCKER_DIR, content: steps.join("\n\n") };
}

/** Compose only accepts lowercase letters, numbers, `-` and `_` in project names, and npm names may have a scope */
export function composeProjectName(projectName: string): string {
	return (
		projectName
			.toLowerCase()
			.replace(/[^a-z0-9_-]+/g, "-")
			.replace(/^[^a-z0-9]+|-+$/g, "") || "app"
	);
}

const volumeName = (folder: string) => `app-${folder.replace(/^\./, "").replace(/_/g, "-")}`;

const list = (key: string, items: readonly string[]) =>
	items.length > 0 ? [`    ${key}:`, ...items.map((item) => `      - ${item}`)] : [];

/** Variables that point the app at the other containers, over the values of .env */
export const appEnvironment = (contributions: readonly DockerContribution[]): string[] =>
	collect(contributions, (item) => item.environment);

/** Name of the app in docker-compose.yml: docker compose exec app ... */
export const APP_SERVICE = "app";

function appService(contributions: readonly DockerContribution[]): ComposeService {
	const services = uniqueServices(contributions).map(({ name }) => name);
	const dataFolders = collect(contributions, (item) => item.dataFolders);
	const memory = contributions.find((item) => item.memory)?.memory ?? "512m";
	const pids = Math.max(200, ...contributions.map((item) => item.pids ?? 0));

	return {
		name: APP_SERVICE,
		volumes: dataFolders.map(volumeName),
		definition: lines(
			"    build:",
			"      context: .",
			`      dockerfile: ${APP_DOCKER_DIR}/${APP_DOCKERFILE}`,
			"      target: production",
			"    init: true",
			"    read_only: true",
			COMPOSE_HARDENING,
			list("ports", ['"4404:4404"', ...collect(contributions, (item) => item.ports).map((port) => `"${port}"`)]),
			"    env_file: .env",
			list("environment", ["NODE_ENV=production", ...appEnvironment(contributions)]),
			list(
				"volumes",
				dataFolders.map((folder) => `${volumeName(folder)}:${WORKDIR}/${folder}`)
			),
			list("tmpfs", ["/tmp"]),
			services.length > 0
				? [
						"    depends_on:",
						...services.flatMap((service) => [`      ${service}:`, "        condition: service_healthy"])
					]
				: [],
			`    mem_limit: ${memory}`,
			`    pids_limit: ${pids}`,
			COMPOSE_LOGGING,
			"    restart: unless-stopped"
		)
	};
}

export function createDockerComposeTemplate(projectName: string, contributions: readonly DockerContribution[]) {
	const services = uniqueServices(contributions);
	return {
		name: COMPOSE_FILE,
		path: "",
		content: composeFile([appService(contributions), ...services], composeProjectName(projectName))
	};
}

/** On top of docker-compose.yml: the app runs start:dev and gets every change of src, while the other services stay as they are */
export const composeDevTemplate = {
	name: COMPOSE_DEV_FILE,
	path: "",
	content: `
# docker compose -f ${COMPOSE_FILE} -f ${COMPOSE_DEV_FILE} up --watch (the docker:dev script)
services:
  ${APP_SERVICE}:
    build:
      target: development
    # Nest writes dist on every change
    read_only: false
    environment:
      - NODE_ENV=development
    # The TypeScript compiler of watch mode needs more than the app
    mem_limit: 2g
    develop:
      watch:
        - action: sync
          path: ./src
          target: ${WORKDIR}/src
        - action: rebuild
          path: package.json
`.trim()
};

/** Commands of the containers, in package.json and in the README */
export function dockerScripts(repl: boolean): { name: string; command: string }[] {
	return [
		{ name: "docker:up", command: "docker compose up -d --build" },
		{ name: "docker:dev", command: `docker compose -f ${COMPOSE_FILE} -f ${COMPOSE_DEV_FILE} up --build --watch` },
		{ name: "docker:down", command: "docker compose down" },
		{ name: "docker:logs", command: `docker compose logs -f ${APP_SERVICE}` },
		{ name: "docker:shell", command: `docker compose exec ${APP_SERVICE} sh` },
		...(repl ? [{ name: "docker:repl", command: `docker compose exec ${APP_SERVICE} node dist/repl.js` }] : [])
	];
}

export function createDockerIgnoreTemplate(): { name: string; path: string; content: string } {
	return {
		name: APP_DOCKERIGNORE,
		path: APP_DOCKER_DIR,
		content: `
node_modules
dist
.git
.gitignore
.env
.env.*
*.md
*.log
.DS_Store
coverage
.nyc_output
`.trim()
	};
}
