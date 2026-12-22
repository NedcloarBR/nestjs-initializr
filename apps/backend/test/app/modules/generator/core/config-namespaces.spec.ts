import "reflect-metadata";
import {
	configNames,
	configNamespaceTemplate,
	LOCAL_CONFIG_SOURCE
} from "../../../../../src/app/modules/generator/core/config-namespaces.js";
import { generateProject } from "../../../../helpers/generate-project.js";

describe("config namespaces", () => {
	it("names everything after the namespace", () => {
		expect(configNames("object-storage")).toEqual({
			file: "object-storage.config",
			constant: "objectStorageConfig",
			type: "ObjectStorageConfig",
			environment: "ObjectStorageEnvironment"
		});
	});

	it("writes the environment class next to the config that reads it", () => {
		const { path, name, content } = configNamespaceTemplate(
			{
				name: "redis",
				validators: ["IsUrl"],
				environment: "@IsUrl()\npublic REDIS_URL!: string;",
				config: "url: env.REDIS_URL"
			},
			LOCAL_CONFIG_SOURCE
		);

		expect(`${path}/${name}`).toBe("src/config/redis.config.ts");
		expect(content).toContain('import { defineConfig, type InferConfig } from "./define-config";');
		expect(content).toContain(
			'export const redisConfig = defineConfig("redis.config.ts", RedisEnvironment, (env) => ({'
		);
		expect(content).toContain("export type RedisConfig = InferConfig<typeof redisConfig>;");
	});
});

describe("generated src/config", () => {
	const MODULES = ["config", "i18n", "necord", "necord-lavalink", "prisma-standalone"] as const;

	it("registers the namespace of every plugin", async () => {
		const { errors, file, paths } = await generateProject({ modules: [...MODULES], docker: true });

		expect(errors).toEqual([]);
		for (const name of ["app", "prisma-database", "discord", "i18n", "lavalink"]) {
			const constant = `${name.replace(/-(\w)/g, (_match, letter: string) => letter.toUpperCase())}Config`;
			expect(paths).toContain(`src/config/${name}.config.ts`);
			expect(file("src/config/index.ts")).toContain(`  ${name.includes("-") ? `"${name}"` : name}: ${constant}`);
		}
		expect(file("src/app/app.module.ts")).toContain("load: configLoad");
		expect(file("src/app/app.module.ts")).toContain('import { configLoad, configValidate } from "@/config";');
	});

	it("leaves only the options of modules in src/config without the config module", async () => {
		const { paths } = await generateProject({ modules: ["i18n", "necord", "prisma-standalone"], docker: true });
		expect(paths.filter((path) => path.startsWith("src/config/"))).toEqual(["src/config/i18n.options.ts"]);
	});

	it("generates the helper when the toolkit is not selected", async () => {
		const { paths, packages, file } = await generateProject({ modules: ["config"], nestVersion: "12" });

		expect(paths).toContain("src/config/define-config.ts");
		expect(packages).not.toContain("@nedcloarbr/nestjs-toolkit");
		expect(file("src/config/index.ts")).toContain('import { defineEnv } from "./define-config";');
	});

	it("uses the helpers of the toolkit when it is selected on NestJS 12", async () => {
		const { paths, file } = await generateProject({ modules: ["config", "toolkit"], nestVersion: "12" });

		expect(paths).not.toContain("src/config/define-config.ts");
		expect(file("src/config/app.config.ts")).toContain('from "@nedcloarbr/nestjs-toolkit";');
		expect(JSON.parse(file("tsconfig.json")).compilerOptions.declaration).toBe(false);
		expect(file("src/config/index.ts")).toContain("export type AppEnv = InferAppConfig<typeof configValidate>;");
	});

	it("keeps the generated helper on NestJS 11, whose toolkit release has no defineConfig", async () => {
		const { paths } = await generateProject({ modules: ["config", "toolkit"], nestVersion: "11" });
		expect(paths).toContain("src/config/define-config.ts");
	});
});
