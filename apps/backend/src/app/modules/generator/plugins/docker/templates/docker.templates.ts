import {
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
}

const packageManagers: Record<PackageManager, PackageManagerData> = {
	npm: {
		files: ["package-lock.json"],
		install: "npm ci",
		build: "npm run build",
		prune: () => "npm prune --omit=dev --ignore-scripts"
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
		corepack: true
	},
	pnpm: {
		files: ["pnpm-lock.yaml", "pnpm-workspace.yaml"],
		install: "pnpm install --frozen-lockfile",
		build: "pnpm build",
		prune: () => "CI=true pnpm prune --prod --ignore-scripts",
		corepack: true
	}
};

const WORKDIR = "/usr/src/app";

const collect = <T>(
	contributions: readonly DockerContribution[],
	pick: (item: DockerContribution) => T[] | undefined
) => [...new Set(contributions.flatMap((item) => pick(item) ?? []))];

const lines = (...groups: (string | string[])[]) => groups.flat().join("\n");

export function createDockerfileTemplate(
	nodeVersion: string,
	packageManager: PackageManager,
	contributions: readonly DockerContribution[]
) {
	const { files, install, build, prune, corepack } = packageManagers[packageManager];
	const installFiles = collect(contributions, (item) => item.installFiles);
	const installVariables = collect(contributions, ({ installEnvironment: variable }) => (variable ? [variable] : []));
	const installEnvironment = installVariables.map((variable) => `${variable} `).join("");
	const packages = collect(contributions, (item) => item.runtimePackages).sort();
	const setup = collect(contributions, (item) => item.runtimeSetup);
	const environment = collect(contributions, (item) => item.runtimeEnvironment);
	const runtimeFiles = collect(contributions, (item) => item.runtimeFiles);
	const dataFolders = collect(contributions, (item) => item.dataFolders).join(" ");
	const command = contributions.find((item) => item.command)?.command;

	const steps = [
		lines(`FROM node:${nodeVersion} AS build`, "", `WORKDIR ${WORKDIR}`),
		...(corepack ? [`RUN corepack enable ${packageManager}`] : []),
		lines(
			`COPY package.json ${files.join(" ")} ./`,
			installFiles.map((file) => `COPY ${file} ./${file}`)
		),
		`RUN ${installEnvironment}${install}`,
		"COPY . .",
		lines(`RUN ${build}`, `RUN ${prune(installEnvironment)}`),
		`FROM node:${nodeVersion}-slim`,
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
		lines(
			"# Any answer counts, so it keeps working when the routes change",
			"HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \\",
			`  CMD ["node", "-e", "fetch('http://127.0.0.1:4404').then(() => process.exit(0), () => process.exit(1))"]`
		),
		command ? `CMD ["sh", "-c", "${command} && exec node dist/main"]` : 'CMD ["node", "dist/main"]'
	];

	return { name: "Dockerfile", path: "", content: steps.join("\n\n") };
}

/** Docker only accepts letters, numbers and `_.-` in names, and npm names may have a scope */
function containerName(projectName: string): string {
	return projectName.replace(/[^a-z0-9_.-]+/gi, "-").replace(/^[^a-z0-9]+/i, "") || "api";
}

const volumeName = (folder: string) => `app-${folder.replace(/^\./, "").replace(/_/g, "-")}`;

const list = (key: string, items: readonly string[]) =>
	items.length > 0 ? [`    ${key}:`, ...items.map((item) => `      - ${item}`)] : [];

function apiService(projectName: string, contributions: readonly DockerContribution[]): ComposeService {
	const name = containerName(projectName);
	const services = contributions.flatMap(({ service }) => service?.name ?? []);
	const dataFolders = collect(contributions, (item) => item.dataFolders);
	const memory = contributions.find((item) => item.memory)?.memory ?? "512m";
	const pids = Math.max(200, ...contributions.map((item) => item.pids ?? 0));

	return {
		name: "api",
		volumes: dataFolders.map(volumeName),
		definition: lines(
			`    container_name: "${name}"`,
			`    hostname: "${name}"`,
			"    build: .",
			"    init: true",
			"    read_only: true",
			COMPOSE_HARDENING,
			list("ports", ['"4404:4404"', ...collect(contributions, (item) => item.ports).map((port) => `"${port}"`)]),
			"    env_file: .env",
			list("environment", ["NODE_ENV=production", ...collect(contributions, (item) => item.environment)]),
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
	const services = contributions.flatMap(({ service }) => service ?? []);
	return {
		name: "docker-compose.yml",
		path: "",
		content: composeFile([apiService(projectName, contributions), ...services])
	};
}

export function createDockerIgnoreTemplate(): { name: string; path: string; content: string } {
	return {
		name: ".dockerignore",
		path: "",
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
