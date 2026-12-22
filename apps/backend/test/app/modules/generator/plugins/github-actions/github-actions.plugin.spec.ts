import { generateProject } from "../../../../../helpers/generate-project.js";

describe("github-actions module", () => {
	it("runs what the project has, with the commands of its package manager", async () => {
		const { file } = await generateProject({
			modules: ["github-actions"],
			packageManager: "pnpm",
			linterFormatter: "biome",
			testRunner: "jest",
			docker: true
		});
		const ci = file(".github/workflows/ci.yml");

		expect(ci).toContain("- run: corepack enable pnpm");
		expect(ci).toContain("- run: pnpm install --frozen-lockfile");
		expect(ci).toContain("- run: pnpm lint");
		expect(ci).toContain("- run: cp .env.example .env.test");
		expect(ci).toContain("- run: pnpm test");
		expect(ci).toContain("docker build --file docker/app/Dockerfile --target production .");
		expect(ci).not.toContain("cache: pnpm");
	});

	it("leaves out the steps of tools the project does not have", async () => {
		const { file } = await generateProject({ modules: ["github-actions"], packageManager: "npm" });
		const ci = file(".github/workflows/ci.yml");

		expect(ci).toContain("cache: npm");
		expect(ci).toContain("- run: npm run build");
		expect(ci).not.toContain("lint");
		expect(ci).not.toContain("test");
		expect(ci).not.toContain("docker build");
	});

	it("updates the packages, the actions and the images with Dependabot", async () => {
		const { file } = await generateProject({ modules: ["github-actions"], docker: true });
		const dependabot = file(".github/dependabot.yml");

		expect(dependabot).toContain("package-ecosystem: npm");
		expect(dependabot).toContain("package-ecosystem: github-actions");
		expect(dependabot).toContain("directory: /docker/app");
		expect(dependabot).toContain("package-ecosystem: docker-compose");
	});

	it("writes only the chosen files", async () => {
		const { paths } = await generateProject({
			modules: ["github-actions"],
			moduleOptions: { "github-actions": { workflows: ["dependabot"] } }
		});

		expect(paths).toContain(".github/dependabot.yml");
		expect(paths).not.toContain(".github/workflows/ci.yml");
	});
});
