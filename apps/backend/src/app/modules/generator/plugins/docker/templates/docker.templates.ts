type PackageManager = "npm" | "yarn" | "pnpm";

interface PackageManagerData {
	/** Files the install needs besides package.json */
	files: string[];
	install: string;
	build: string;
	/** Whether the Node.js image needs Corepack to run the version pinned in package.json */
	corepack?: boolean;
}

const packageManagers: Record<PackageManager, PackageManagerData> = {
	npm: { files: ["package-lock.json"], install: "npm ci", build: "npm run build" },
	yarn: {
		files: ["yarn.lock", ".yarnrc.yml"],
		install: "yarn install --immutable",
		build: "yarn build",
		corepack: true
	},
	pnpm: {
		files: ["pnpm-lock.yaml", "pnpm-workspace.yaml"],
		install: "pnpm install --frozen-lockfile",
		build: "pnpm build",
		corepack: true
	}
};

export function createDockerfileTemplate(
	nodeVersion: string,
	packageManager: PackageManager
): { name: string; path: string; content: string } {
	const pmData = packageManagers[packageManager];

	return {
		name: "Dockerfile",
		path: "",
		content: `
FROM node:${nodeVersion}

WORKDIR /usr/src/app
${pmData.corepack ? `\nRUN corepack enable ${packageManager}\n` : ""}
COPY package.json ${pmData.files.join(" ")} ./

RUN ${pmData.install}

COPY . .

RUN ${pmData.build}

EXPOSE 4404

CMD ["node", "dist/main"]
`.trim()
	};
}

export function createDockerComposeTemplate(projectName: string): { name: string; path: string; content: string } {
	return {
		name: "docker-compose.yml",
		path: "",
		content: `
services:
  api:
    container_name: "${projectName}"
    build:
      context: .
      dockerfile: Dockerfile
    ports:
      - "4404:4404"
    env_file: .env
    environment:
      - NODE_ENV=production
    restart: unless-stopped
`.trim()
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
