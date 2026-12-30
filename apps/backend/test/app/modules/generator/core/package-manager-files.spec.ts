import { getPackageOverrides } from "../../../../../src/app/constants/packages/index.js";
import {
	getPackageJsonBuildApprovals,
	getPackageJsonOverrides,
	getPackageManagerFiles
} from "../../../../../src/app/modules/generator/core/package-manager-files.js";

describe("getPackageManagerFiles()", () => {
	it("approves the build scripts pnpm 11+ would otherwise reject", () => {
		const [workspace] = getPackageManagerFiles("pnpm");

		expect(workspace.name).toBe("pnpm-workspace.yaml");
		expect(workspace.path).toBe("");
		expect(workspace.content).toContain('  "@prisma/engines": true');
		expect(workspace.content).toContain("  puppeteer: true");
		expect(workspace.content).toContain("  necord: false");
	});

	it("makes yarn install into node_modules, which start:prod needs", () => {
		const [config] = getPackageManagerFiles("yarn");
		expect(config).toMatchObject({ name: ".yarnrc.yml", content: "nodeLinker: node-modules\n" });
	});

	it("ships the Yarn release in .yarn/releases and points yarnPath at it", () => {
		const [config, release] = getPackageManagerFiles("yarn", [], { version: "4.19.0", content: "// yarn" });

		expect(config.content).toBe("nodeLinker: node-modules\n\nyarnPath: .yarn/releases/yarn-4.19.0.cjs\n");
		expect(release).toEqual({ name: "yarn-4.19.0.cjs", path: ".yarn/releases", content: "// yarn" });
	});

	it("approves the same build scripts for Yarn, which skips them all since 4.14", () => {
		const { dependenciesMeta } = getPackageJsonBuildApprovals("yarn") as { dependenciesMeta: object };

		expect(dependenciesMeta).toMatchObject({ "better-sqlite3": { built: true }, prisma: { built: true } });
		expect(dependenciesMeta).not.toHaveProperty("necord");
		expect(getPackageJsonBuildApprovals("npm")).toEqual({});
	});

	it("adds nothing for npm", () => {
		expect(getPackageManagerFiles("npm")).toEqual([]);
	});
});

describe("transitive overrides", () => {
	const nest11 = getPackageOverrides(["@nestjs/graphql", "prisma"], { nestVersion: "11", nodeVersion: "24" });

	it("only cover packages the project uses, on the NestJS majors that need them", () => {
		expect(getPackageOverrides([], { nestVersion: "11", nodeVersion: "24" })).toEqual([]);
		expect(
			getPackageOverrides(["@nestjs/graphql", "prisma"], { nestVersion: "12", nodeVersion: "24" }).map(
				({ name }) => name
			)
		).toEqual(["minimatch", "effect", "mysql2"]);
		expect(nest11.map(({ name }) => name)).toEqual(["effect", "mysql2", "@graphql-tools/utils", "ws"]);
	});

	it("keep better-sqlite3 on the last release with binaries for Node.js 20", () => {
		const sqlite = (nodeVersion: "20" | "22") =>
			getPackageOverrides(["@prisma/adapter-better-sqlite3"], { nestVersion: "12", nodeVersion });

		const sqliteOverride = { name: "better-sqlite3", version: "~12.9.0", parent: "@prisma/adapter-better-sqlite3" };

		expect(sqlite("20")).toContainEqual(sqliteOverride);
		expect(sqlite("22")).not.toContainEqual(sqliteOverride);
	});

	it("let serve-static 5 use the @fastify/static that the NestJS 11 Fastify adapter requires", () => {
		const overridden = (dependencies: string[], nestVersion: "11" | "12") =>
			getPackageOverrides(dependencies, { nestVersion, nodeVersion: "24" }).some(
				({ name, parent }) => name === "@fastify/static" && parent === "@nestjs/serve-static"
			);

		expect(overridden(["@nestjs/serve-static", "@fastify/static"], "11")).toBe(true);
		expect(overridden(["@nestjs/serve-static"], "11")).toBe(false);
		expect(overridden(["@fastify/static"], "11")).toBe(false);
		expect(overridden(["@nestjs/serve-static", "@fastify/static"], "12")).toBe(false);
	});

	it("are written in each package manager's format", () => {
		expect(getPackageJsonOverrides("npm", nest11)).toEqual({
			overrides: {
				"@prisma/config": { effect: "^3.22.1" },
				prisma: { mysql2: "^3.25.0" },
				"@nestjs/graphql": { "@graphql-tools/utils": "^12.0.2", ws: "^8.23.0" }
			}
		});
		expect(getPackageJsonOverrides("yarn", nest11)).toMatchObject({
			resolutions: { "@prisma/config/effect": "^3.22.1", "prisma/mysql2": "^3.25.0" }
		});
		expect(getPackageJsonOverrides("pnpm", nest11)).toEqual({});
		expect(getPackageManagerFiles("pnpm", nest11)[0].content).toContain(
			'overrides:\n  "@prisma/config>effect": "^3.22.1"'
		);
	});

	it("add nothing when there is nothing to override", () => {
		expect(getPackageJsonOverrides("npm", [])).toEqual({});
		expect(getPackageManagerFiles("pnpm")[0].content).not.toContain("overrides:");
	});
});
