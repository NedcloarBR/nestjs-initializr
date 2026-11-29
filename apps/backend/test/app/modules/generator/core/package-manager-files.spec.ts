import { getPackageManagerFiles } from "../../../../../src/app/modules/generator/core/package-manager-files.js";

describe("getPackageManagerFiles()", () => {
	it("approves the build scripts pnpm 11+ would otherwise reject", () => {
		const [workspace] = getPackageManagerFiles("pnpm");

		expect(workspace.name).toBe("pnpm-workspace.yaml");
		expect(workspace.path).toBe("");
		expect(workspace.content).toContain('  "@prisma/engines": true');
		expect(workspace.content).toContain("  puppeteer: true");
		expect(workspace.content).toContain("  necord: false");
	});

	it.each(["npm", "yarn"])("adds nothing for %s", (packageManager) => {
		expect(getPackageManagerFiles(packageManager)).toEqual([]);
	});
});
