import { getPackageOverrides } from "../../../../../src/app/constants/packages/index.js";
import {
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

	it("adds nothing for npm", () => {
		expect(getPackageManagerFiles("npm")).toEqual([]);
	});
});

describe("transitive overrides", () => {
	const nest11 = getPackageOverrides(["@nestjs/graphql", "prisma"], "11");

	it("only cover packages the project uses, on the NestJS majors that need them", () => {
		expect(getPackageOverrides([], "11")).toEqual([]);
		expect(getPackageOverrides(["@nestjs/graphql", "prisma"], "12").map(({ name }) => name)).toEqual([
			"minimatch",
			"effect"
		]);
		expect(nest11.map(({ name }) => name)).toEqual(["effect", "@graphql-tools/utils", "ws"]);
	});

	it("are written in each package manager's format", () => {
		expect(getPackageJsonOverrides("npm", nest11)).toEqual({
			overrides: {
				"@prisma/config": { effect: "^3.22.1" },
				"@nestjs/graphql": { "@graphql-tools/utils": "^12.0.2", ws: "^8.23.0" }
			}
		});
		expect(getPackageJsonOverrides("yarn", nest11)).toMatchObject({
			resolutions: { "@prisma/config/effect": "^3.22.1" }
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
