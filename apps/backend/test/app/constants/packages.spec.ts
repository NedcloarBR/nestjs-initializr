import { resolveNodeEngine } from "../../../src/app/constants/nest-versions.js";
import {
	DEV_NPM_DEPENDENCIES,
	getCommonPackages,
	getPlatformPackages,
	NPM_DEPENDENCIES,
	resolveDevPackage,
	resolvePackage
} from "../../../src/app/constants/packages/index.js";

const v11 = { nestVersion: "11", nodeVersion: "22" } as const;
const v12 = { nestVersion: "12", nodeVersion: "22" } as const;

describe("package version resolution", () => {
	it("uses the baseline catalog for NestJS 11", () => {
		expect(resolvePackage("@nestjs/core", v11)).toEqual({
			name: "@nestjs/core",
			version: NPM_DEPENDENCIES["@nestjs/core"].version,
			dev: false
		});
	});

	it("applies NestJS 12 overrides", () => {
		expect(resolvePackage("@nestjs/core", v12).version).toMatch(/^\^12\./);
		expect(resolveDevPackage("typescript", v12).version).toMatch(/^\^6\./);
	});

	it("keeps the baseline version when there is no override", () => {
		expect(resolvePackage("reflect-metadata", v12).version).toBe(NPM_DEPENDENCIES["reflect-metadata"].version);
	});

	it("matches @types/node to the project's Node.js version", () => {
		expect(resolveDevPackage("@types/node", { nestVersion: "12", nodeVersion: "20" }).version).toBe("^20.19.0");
		expect(resolveDevPackage("@types/node", { nestVersion: "12", nodeVersion: "24" }).version).toBe("^24.0.0");
	});

	it("uses the previous even major's @types/node for odd Node.js versions, which have no published types", () => {
		expect(resolveDevPackage("@types/node", { nestVersion: "11", nodeVersion: "21" }).version).toBe("^20.19.0");
		expect(resolveDevPackage("@types/node", { nestVersion: "11", nodeVersion: "23" }).version).toBe("^22.12.0");
	});

	it("keeps Vitest 3 on the odd Node.js majors Vitest 4 does not support", () => {
		const versionOn = (nodeVersion: "21" | "22" | "23") =>
			resolveDevPackage("vitest", { nestVersion: "11", nodeVersion }).version;

		expect(versionOn("21")).toBe("^3.2.2");
		expect(versionOn("22")).toBe("^4.1.12");
		expect(versionOn("23")).toBe("^3.2.2");
	});

	it("applies Node.js overrides after the NestJS ones", () => {
		// nestjs-i18n 10.7+ requires Node.js 22
		expect(resolvePackage("nestjs-i18n", { nestVersion: "12", nodeVersion: "20" }).version).toBe("~10.6.0");
		expect(resolvePackage("nestjs-i18n", { nestVersion: "12", nodeVersion: "24" }).version).toBe("^10.8.5");
		expect(DEV_NPM_DEPENDENCIES.husky.version).toBeDefined();
	});

	it("puts every @nestjs/* common package on the selected major", () => {
		for (const target of [v11, v12]) {
			const nestPackages = getCommonPackages(target).filter(
				(pkg) => pkg.name.startsWith("@nestjs/") && pkg.name !== "@nestjs/cli" && pkg.name !== "@nestjs/schematics"
			);
			for (const pkg of nestPackages) {
				expect(pkg.version).toMatch(new RegExp(`^\\^${target.nestVersion}\\.`));
			}
		}
	});

	it("pins fastify to an exact version, so it stays the same copy @nestjs/platform-fastify installs", () => {
		expect(resolvePackage("fastify", v11).version).toMatch(/^\d+\.\d+\.\d+$/);
		expect(resolvePackage("fastify", v12).version).toMatch(/^\d+\.\d+\.\d+$/);
	});

	it("resolves the platform packages for each adapter", () => {
		expect(getPlatformPackages("fastify", v12).map((p) => p.name)).toEqual(["@nestjs/platform-fastify", "fastify"]);
		expect(getPlatformPackages("express", v12).map((p) => p.name)).toEqual(["@nestjs/platform-express", "express"]);
		expect(getPlatformPackages("node", v12)).toEqual([
			{ name: "@nestjs/platform-node", version: NPM_DEPENDENCIES["@nestjs/platform-node"].version, dev: false }
		]);
	});
});

describe("resolveNodeEngine()", () => {
	it("keeps the major-only range on NestJS 11", () => {
		expect(resolveNodeEngine("11", "20")).toBe(">=20");
	});

	it("raises the minimum on NestJS 11 when the project has ESM-only packages", () => {
		expect(resolveNodeEngine("11", "20", true)).toBe(">=20.19.0");
		expect(resolveNodeEngine("11", "24", true)).toBe(">=24");
	});

	it("requires the require(esm) capable minors on NestJS 12", () => {
		expect(resolveNodeEngine("12", "20")).toBe(">=20.19.0");
		expect(resolveNodeEngine("12", "22")).toBe(">=22.12.0");
		expect(resolveNodeEngine("12", "24")).toBe(">=24");
	});
});
