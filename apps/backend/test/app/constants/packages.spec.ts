import { resolveNodeEngine } from "../../../src/app/constants/nest-versions.js";
import {
	DEV_NPM_DEPENDENCIES,
	getCommonPackages,
	getPlatformPackages,
	NPM_DEPENDENCIES,
	resolveDevPackage,
	resolvePackage
} from "../../../src/app/constants/packages/index.js";

describe("package version resolution", () => {
	it("uses the baseline catalog for NestJS 11", () => {
		expect(resolvePackage("@nestjs/core", "11")).toEqual({
			name: "@nestjs/core",
			version: NPM_DEPENDENCIES["@nestjs/core"].version,
			dev: false
		});
	});

	it("applies NestJS 12 overrides", () => {
		expect(resolvePackage("@nestjs/core", "12").version).toMatch(/^\^12\./);
		expect(resolveDevPackage("typescript", "12").version).toMatch(/^\^6\./);
	});

	it("keeps the baseline version when there is no override", () => {
		expect(resolveDevPackage("husky", "12").version).toBe(DEV_NPM_DEPENDENCIES.husky.version);
	});

	it("puts every @nestjs/* common package on the selected major", () => {
		for (const version of ["11", "12"] as const) {
			const nestPackages = getCommonPackages(version).filter(
				(pkg) => pkg.name.startsWith("@nestjs/") && pkg.name !== "@nestjs/cli" && pkg.name !== "@nestjs/schematics"
			);
			for (const pkg of nestPackages) {
				expect(pkg.version).toMatch(new RegExp(`^\\^${version}\\.`));
			}
		}
	});

	it("resolves the platform packages for each adapter", () => {
		expect(getPlatformPackages("fastify", "12").map((p) => p.name)).toEqual(["@nestjs/platform-fastify", "fastify"]);
		expect(getPlatformPackages("express", "12").map((p) => p.name)).toEqual(["@nestjs/platform-express", "express"]);
		expect(getPlatformPackages("node", "12")).toEqual([
			{ name: "@nestjs/platform-node", version: NPM_DEPENDENCIES["@nestjs/platform-node"].version, dev: false }
		]);
	});
});

describe("resolveNodeEngine()", () => {
	it("keeps the major-only range on NestJS 11", () => {
		expect(resolveNodeEngine("11", "20")).toBe(">=20");
	});

	it("requires the require(esm) capable minors on NestJS 12", () => {
		expect(resolveNodeEngine("12", "20")).toBe(">=20.19.0");
		expect(resolveNodeEngine("12", "22")).toBe(">=22.12.0");
		expect(resolveNodeEngine("12", "24")).toBe(">=24");
	});
});
