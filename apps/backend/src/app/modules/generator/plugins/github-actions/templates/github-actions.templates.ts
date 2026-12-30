import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { NodeVersion } from "../../../../../constants/nest-versions.js";
import { APP_DOCKER_DIR } from "../../../core/docker-contributions.js";
import type { UsageNote } from "../../../core/usage-notes.js";

export const GITHUB_WORKFLOWS = ["ci", "dependabot"] as const;
export type GithubWorkflow = (typeof GITHUB_WORKFLOWS)[number];

type PackageManager = "npm" | "yarn" | "pnpm";

/** Pinned by commit, as the tags of an action can move; Dependabot updates the pin and the comment */
const CHECKOUT = "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1";
const SETUP_NODE = "actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0";

/** The same commands as the Dockerfile: the lockfile decides the versions */
const INSTALL: Record<PackageManager, string> = {
	npm: "npm ci",
	yarn: "yarn install --immutable",
	pnpm: "pnpm install --frozen-lockfile"
};

const RUN: Record<PackageManager, string> = { npm: "npm run", yarn: "yarn", pnpm: "pnpm" };

interface CiOptions {
	packageManager: PackageManager;
	nodeVersion: NodeVersion;
	lint: boolean;
	testRunner?: "jest" | "vitest";
	docker: boolean;
}

function setupSteps({ packageManager, nodeVersion }: CiOptions): string[] {
	// setup-node caches the store of pnpm only when pnpm already exists, so pnpm comes from corepack, uncached
	const cache = packageManager === "pnpm" ? "" : `\n          cache: ${packageManager}`;
	return [
		`      - uses: ${CHECKOUT}`,
		`      - uses: ${SETUP_NODE}\n        with:\n          node-version: ${nodeVersion}${cache}`,
		...(packageManager === "pnpm" ? ["      - run: corepack enable pnpm"] : []),
		`      - run: ${INSTALL[packageManager]}`
	];
}

function checkSteps(options: CiOptions): string[] {
	const run = RUN[options.packageManager];
	return [
		...(options.lint ? [`      - run: ${run} lint`] : []),
		`      - run: ${run} build`,
		...(options.testRunner === "jest"
			? ["      # The test scripts load .env.test, which is not committed", "      - run: cp .env.example .env.test"]
			: []),
		...(options.testRunner ? [`      - run: ${run} test`] : [])
	];
}

const dockerJob = `
  image:
    runs-on: ubuntu-24.04
    steps:
      - uses: ${CHECKOUT}
      - run: docker build --file ${APP_DOCKER_DIR}/Dockerfile --target production .`;

/** Lint, build and unit tests on every push to main and pull request; the image is built in parallel */
export function ciWorkflowTemplate(options: CiOptions): GeneratedFile {
	return {
		name: "ci.yml",
		path: ".github/workflows",
		content: `
name: CI

on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read

concurrency:
  group: ci-\${{ github.ref }}
  cancel-in-progress: true

jobs:
  check:
    runs-on: ubuntu-24.04
    steps:
${[...setupSteps(options), ...checkSteps(options)].join("\n")}
${options.docker ? dockerJob : ""}`.trim()
	};
}

const weekly = "    schedule:\n      interval: weekly";

/** Weekly updates of the packages, grouped so NestJS moves as one, and of the actions and images when there are any */
export function dependabotTemplate({ ci, docker }: { ci: boolean; docker: boolean }): GeneratedFile {
	const updates = [
		`  - package-ecosystem: npm
    directory: /
${weekly}
    groups:
      nestjs:
        patterns: ["@nestjs/*"]
      dependencies:
        patterns: ["*"]
        update-types: [minor, patch]`,
		...(ci ? [`  - package-ecosystem: github-actions\n    directory: /\n${weekly}`] : []),
		...(docker
			? [
					`  - package-ecosystem: docker\n    directory: /${APP_DOCKER_DIR}\n${weekly}`,
					`  - package-ecosystem: docker-compose\n    directory: /\n${weekly}`
				]
			: [])
	];
	return { name: "dependabot.yml", path: ".github", content: `version: 2\nupdates:\n${updates.join("\n")}` };
}

export const GITHUB_ACTIONS_USAGE: UsageNote = {
	title: "GitHub Actions",
	text: "The CI installs with the lockfile, as the Dockerfile does: commit it after the first install. It lints, builds and runs the unit tests; the e2e tests need the services of `docker compose` running."
};
