import "reflect-metadata";
import { PluginContainer } from "../../../../../../src/app/modules/generator/core/plugin-container.js";
import { PluginExecutor } from "../../../../../../src/app/modules/generator/core/plugin-executor.js";
import { CorePlugin } from "../../../../../../src/app/modules/generator/plugins/core/core.plugin.js";
import { DockerPlugin } from "../../../../../../src/app/modules/generator/plugins/docker/docker.plugin.js";
import { PrismaPlugin } from "../../../../../../src/app/modules/generator/plugins/prisma/standalone/prisma-standalone.plugin.js";
import { makeContext } from "../../../../../helpers/make-context.js";

async function dockerTemplatesFor(packageManager: "npm" | "yarn" | "pnpm") {
	const container = new PluginContainer();
	container.registerAll([CorePlugin, DockerPlugin, PrismaPlugin]);

	const ctx = makeContext({ modules: ["prisma-standalone"], docker: true, packageManager });
	const { files } = await new PluginExecutor(container).execute(ctx, ["prisma-standalone"]);
	const content = (path: string, name: string) =>
		files.find((file) => file.path === path && file.name === name)?.content ?? "";

	return {
		compose: content("", "docker-compose.yml"),
		dockerfile: content("docker/app", "Dockerfile"),
		postgresDockerfile: content("docker/postgres", "Dockerfile"),
		env: content("", ".env")
	};
}

describe("Prisma with PostgreSQL in Docker", () => {
	it("keeps the compose file free of tabs, which YAML rejects", async () => {
		const { compose } = await dockerTemplatesFor("npm");
		expect(compose).not.toContain("\t");
	});

	it("runs the official image hardened and published on the host only", async () => {
		const { compose, postgresDockerfile } = await dockerTemplatesFor("npm");

		expect(postgresDockerfile).toMatch(/^FROM postgres:/m);
		expect(postgresDockerfile).toContain("USER postgres");
		for (const rule of ["read_only: true", "no-new-privileges:true", "cap_drop:", "mem_limit:", "pids_limit:"]) {
			expect(compose).toContain(rule);
		}
		expect(compose).toMatch(/"127\.0\.0\.1:.+:5432"/);
	});

	it("starts the API after the database, pointing at its service", async () => {
		const { compose } = await dockerTemplatesFor("npm");
		expect(compose).toContain("condition: service_healthy");
		expect(compose).toContain("@postgres:5432/");
	});

	it.each(["npm", "yarn", "pnpm"] as const)(
		"copies the schema before the %s install generates the client",
		async (pm) => {
			const { dockerfile } = await dockerTemplatesFor(pm);
			const schema = dockerfile.indexOf("COPY prisma ./prisma");
			expect(schema).toBeGreaterThan(-1);
			expect(dockerfile.search(/RUN --mount=type=cache,target=\S+ DATABASE_URL=unused/)).toBeGreaterThan(schema);
		}
	);

	it("uses the same random password in the URL and in the container", async () => {
		const { env } = await dockerTemplatesFor("npm");
		const password = env.match(/^POSTGRES_PASSWORD=(.+)$/m)?.[1];
		expect(password).toMatch(/^\{\{secret:/);
		expect(env).toContain(`:${password}@localhost`);
	});
});
