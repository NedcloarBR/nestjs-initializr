import type { GeneratedFile } from "../../../../../src/app/common/interfaces/index.js";
import { transformToEsm } from "../../../../../src/app/modules/generator/core/esm-transformer.js";

function file(path: string, name: string, content = ""): GeneratedFile {
	return { path, name, content };
}

function contentOf(files: GeneratedFile[], path: string, name: string): string {
	const found = files.find((f) => f.path === path && f.name === name);
	if (!found) throw new Error(`${path}/${name} not found`);
	return found.content;
}

describe("transformToEsm()", () => {
	const project = [
		file("src", "app.service.ts"),
		file("src/modules", "index.ts"),
		file("src/modules/config", "config.service.ts"),
		file("src/constants", "services.ts")
	];

	it("adds .js to relative imports of files", () => {
		const files = transformToEsm([
			...project,
			file("src", "app.module.ts", 'import { AppService } from "./app.service";')
		]);

		expect(contentOf(files, "src", "app.module.ts")).toBe('import { AppService } from "./app.service.js";');
	});

	it("resolves directory imports to index.js", () => {
		const files = transformToEsm([...project, file("src", "app.module.ts", 'import { A } from "./modules";')]);

		expect(contentOf(files, "src", "app.module.ts")).toBe('import { A } from "./modules/index.js";');
	});

	it("rewrites @/ aliases to relative paths", () => {
		const files = transformToEsm([
			...project,
			file(
				"src/modules/config",
				"config.module.ts",
				'import { PRISMA_SERVICE } from "@/database/prisma/prisma.constants";'
			)
		]);

		expect(contentOf(files, "src/modules/config", "config.module.ts")).toBe(
			'import { PRISMA_SERVICE } from "../../database/prisma/prisma.constants.js";'
		);
	});

	it("rewrites the @/modules barrel injected into AppModule", () => {
		const files = transformToEsm([...project, file("src", "app.module.ts", 'import { A } from "@/modules";')]);

		expect(contentOf(files, "src", "app.module.ts")).toBe('import { A } from "./modules/index.js";');
	});

	it("handles export-from, type imports, side-effect and dynamic imports", () => {
		const source = [
			'export { ConfigService } from "./config/config.service";',
			'import type { X } from "../constants/services";',
			'import "./config/config.service";',
			'const m = await import("./config/config.service");'
		].join("\n");

		const files = transformToEsm([...project, file("src/modules", "barrel.ts", source)]);

		expect(contentOf(files, "src/modules", "barrel.ts")).toBe(
			[
				'export { ConfigService } from "./config/config.service.js";',
				'import type { X } from "../constants/services.js";',
				'import "./config/config.service.js";',
				'const m = await import("./config/config.service.js");'
			].join("\n")
		);
	});

	it("appends .js to targets generated outside the plugin system (e.g. Prisma client)", () => {
		const files = transformToEsm([
			file("src/modules/database", "prisma.service.ts", 'import { PrismaClient } from "@/__generated__/prisma/client";')
		]);

		expect(contentOf(files, "src/modules/database", "prisma.service.ts")).toBe(
			'import { PrismaClient } from "../../__generated__/prisma/client.js";'
		);
	});

	it("leaves package imports and explicit extensions untouched", () => {
		const source = [
			'import { Module } from "@nestjs/common";',
			'import path from "node:path";',
			'import data from "./data.json";',
			'import { A } from "./already.js";'
		].join("\n");

		const files = transformToEsm([file("src", "main.ts", source)]);

		expect(contentOf(files, "src", "main.ts")).toBe(source);
	});

	it("replaces __dirname and __filename with import.meta equivalents", () => {
		const files = transformToEsm([file("src", "main.ts", "path.join(__dirname, __filename);")]);

		expect(contentOf(files, "src", "main.ts")).toBe("path.join(import.meta.dirname, import.meta.filename);");
	});

	it("does not touch files outside src or non-TypeScript files", () => {
		const root = file("", "vitest.config.ts", 'import { a } from "./b";');
		const json = file("src", "data.json", '{ "from": "./x" }');

		const files = transformToEsm([root, json]);

		expect(files).toEqual([root, json]);
	});
});
