import { generateProject } from "../../../../../helpers/generate-project.js";

describe("devcontainer module", () => {
	it("runs only Node.js without Docker, with the extensions of the project's tools", async () => {
		const { file, paths } = await generateProject({
			modules: ["devcontainer"],
			packageManager: "pnpm",
			linterFormatter: "biome",
			testRunner: "vitest"
		});
		const config = JSON.parse(file(".devcontainer/devcontainer.json"));

		expect(config.image).toMatch(/^mcr\.microsoft\.com\/devcontainers\/typescript-node:4-\d+-trixie$/);
		expect(config.workspaceFolder).toBeUndefined();
		expect(config.postCreateCommand).toBe("sudo corepack enable pnpm && pnpm install");
		expect(config.customizations.vscode.extensions).toEqual(["biomejs.biome", "vitest.explorer"]);
		expect(paths).not.toContain(".devcontainer/compose.yml");
	});

	it("runs beside the services of docker-compose.yml with Docker, pointed at them", async () => {
		const { file } = await generateProject({
			modules: ["devcontainer", "microservices"],
			moduleOptions: { microservices: { transport: "nats" } },
			docker: true
		});
		const config = JSON.parse(file(".devcontainer/devcontainer.json"));
		const compose = file(".devcontainer/compose.yml");

		expect(config.dockerComposeFile).toEqual(["../docker-compose.yml", "compose.yml"]);
		expect(config.runServices).toEqual(["workspace", "nats"]);
		expect(compose).toContain(`- .:${config.workspaceFolder}:cached`);
		expect(compose).toContain("- NATS_URL=nats://nats:4222");
		expect(compose).toContain("nats:\n        condition: service_healthy");
	});
});
