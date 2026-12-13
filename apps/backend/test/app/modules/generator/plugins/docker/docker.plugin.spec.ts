import "reflect-metadata";
import { DockerPlugin } from "../../../../../../src/app/modules/generator/plugins/docker/docker.plugin.js";
import { generateProject } from "../../../../../helpers/generate-project.js";
import { makeContext } from "../../../../../helpers/make-context.js";

describe("DockerPlugin", () => {
	let plugin: DockerPlugin;

	beforeEach(() => {
		plugin = new DockerPlugin();
	});

	describe("shouldActivate()", () => {
		it("returns true when docker is enabled", () => {
			const ctx = makeContext({ docker: true });
			expect(plugin.shouldActivate!(ctx)).toBe(true);
		});

		it("returns false when docker is disabled", () => {
			const ctx = makeContext({ docker: false });
			expect(plugin.shouldActivate!(ctx)).toBe(false);
		});
	});

	describe("generated files", () => {
		const generate = (metadata: Parameters<typeof generateProject>[0] = {}) =>
			generateProject({ docker: true, ...metadata });

		it.each([
			["npm", "npm ci"],
			["yarn", "yarn install --immutable"],
			["pnpm", "pnpm install --frozen-lockfile"]
		] as const)("installs with %s and keeps only production dependencies", async (packageManager, install) => {
			const { file } = await generate({ packageManager, packageJson: { name: "app", nodeVersion: "22" } });
			const [build, runtime] = file("Dockerfile").split("FROM node:22-slim");

			expect(build).toMatch(/^FROM node:22 AS build/);
			expect(build).toContain(`RUN ${install}`);
			expect(build).toMatch(/prune|focus --production/);
			expect(runtime).toContain("rm -rf /usr/local/lib/node_modules");
			expect(runtime).toContain("USER node");
			expect(runtime).toContain("HEALTHCHECK");
		});

		it("gives projects with an npm scope a container name Docker accepts", async () => {
			const { file } = await generate({ packageJson: { name: "@org/awesome-api", nodeVersion: "24" } });
			expect(file("docker-compose.yml")).toContain('container_name: "org-awesome-api"');
		});

		it("keeps the GraphQL schema in memory, since the container cannot write it", async () => {
			const { file } = await generate({ modules: ["graphql"] });
			expect(file("src/app.module.ts")).toMatch(/autoSchemaFile:\s*process\.env\.NODE_ENV === "production" \|\|/);
		});

		it("hardens every service and joins the volumes of every module", async () => {
			const { errors, file } = await generate({
				modules: ["prisma-standalone", "necord", "necord-lavalink", "nestwhats"],
				moduleOptions: {
					nestwhats: { platforms: ["whatsapp-web.js", "baileys"], extensions: ["dashboard"] }
				}
			});
			const compose = file("docker-compose.yml");
			const services = compose
				.split(/^volumes:$/m)[0]
				.split(/^ {2}(?=\w+:$)/m)
				.slice(1);

			expect(errors).toEqual([]);
			expect(compose).not.toContain("\t");
			expect(services.map((service) => service.split(":")[0])).toEqual(["api", "postgres", "lavalink"]);
			for (const service of services) {
				for (const rule of ["read_only: true", "no-new-privileges:true", "- ALL", "mem_limit:", "pids_limit:"]) {
					expect(service).toContain(rule);
				}
			}
			expect(compose.match(/^volumes:$/gm)).toHaveLength(1);
			for (const volume of ["app-wwebjs-auth", "app-baileys-auth", "app-nestwhats", "postgres-data"]) {
				expect(compose).toMatch(new RegExp(`^ {2}${volume}:$`, "m"));
			}
			expect(compose).toContain("127.0.0.1:4000:4000");
			expect(file("Dockerfile")).toContain("--no-install-recommends chromium");
			expect(file("Dockerfile")).toContain("/etc/chromium.d/docker");
		});
	});

	it("starts Lavalink with a random password, also in projects without the docker module", async () => {
		const { file } = await generateProject({
			modules: ["necord", "necord-lavalink"],
			docker: false
		});
		const files = ["docker-compose.yml", "lavalink/application.yml", ".env"].map(file).join("\n");

		expect(file("docker-compose.yml")).toMatch(/^services:\n {2}lavalink:/);
		expect(files).not.toContain("youshallnotpass");
		expect(file(".env")).toMatch(/DISCORD_LAVALINK_PASSWORD="?\{\{secret:/);
	});
});
