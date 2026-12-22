import "reflect-metadata";
import { HuskyPlugin } from "../../../../../../src/app/modules/generator/plugins/husky/husky.plugin.js";
import { makeContext } from "../../../../../helpers/make-context.js";

describe("HuskyPlugin", () => {
	let plugin: HuskyPlugin;

	beforeEach(() => {
		plugin = new HuskyPlugin();
	});

	describe("shouldActivate()", () => {
		it("returns true when husky module is selected", () => {
			const ctx = makeContext({ modules: ["husky"] });
			expect(plugin.shouldActivate!(ctx)).toBe(true);
		});

		it("returns false when husky module is not selected", () => {
			const ctx = makeContext({ modules: [] });
			expect(plugin.shouldActivate!(ctx)).toBe(false);
		});
	});

	describe("generate()", () => {
		it("creates pre-commit and commit-msg hooks", async () => {
			const ctx = makeContext({ modules: ["husky"] });
			const result = await plugin.generate(ctx);

			const names = result.files.map((f) => f.name);
			expect(names).toContain("pre-commit");
			expect(names).toContain("commit-msg");
		});

		it("passes the commit message file Husky 9 gives the hook to commitlint", async () => {
			const result = await plugin.generate(makeContext({ modules: ["husky"] }));

			expect(result.files.find((f) => f.name === "commit-msg")?.content).toContain('--edit "$1"');
		});

		it("creates commitlint and lint-staged config files", async () => {
			const ctx = makeContext({ modules: ["husky"] });
			const result = await plugin.generate(ctx);

			const names = result.files.map((f) => f.name);
			expect(names).toContain(".commitlintrc.json");
			expect(names).toContain(".lintstagedrc.json");
		});

		it("adds required dev dependencies", async () => {
			const ctx = makeContext({ modules: ["husky"] });
			const result = await plugin.generate(ctx);

			const pkgNames = result.packages.map((p) => p.name);
			expect(pkgNames).toContain("husky");
			expect(pkgNames).toContain("lint-staged");
			expect(pkgNames).toContain("@commitlint/cli");
			expect(pkgNames).toContain("@commitlint/config-angular");
		});

		it("all added packages are dev dependencies", async () => {
			const ctx = makeContext({ modules: ["husky"] });
			const result = await plugin.generate(ctx);

			for (const pkg of result.packages) {
				expect(pkg.dev).toBe(true);
			}
		});

		it("adds the prepare script", async () => {
			const ctx = makeContext({ modules: ["husky"] });
			const result = await plugin.generate(ctx);

			expect(result.scripts).toContainEqual({ name: "prepare", command: "husky" });
		});

		it("pre-commit hook content references the package manager", async () => {
			const ctx = makeContext({ modules: ["husky"], packageManager: "pnpm" });
			const result = await plugin.generate(ctx);

			const preCommit = result.files.find((f) => f.name === "pre-commit")!;
			expect(preCommit.content).toContain("pnpm");
		});

		it(".lintstagedrc.json content reflects biome when biome is selected", async () => {
			const ctx = makeContext({ modules: ["husky"], linterFormatter: "biome" });
			const result = await plugin.generate(ctx);

			const lintStaged = result.files.find((f) => f.name === ".lintstagedrc.json")!;
			expect(lintStaged.content).toContain("biome");
		});

		it(".lintstagedrc.json content reflects eslint-prettier when selected", async () => {
			const ctx = makeContext({ modules: ["husky"], linterFormatter: "eslint-prettier" });
			const result = await plugin.generate(ctx);

			const lintStaged = result.files.find((f) => f.name === ".lintstagedrc.json")!;
			expect(lintStaged.content).toMatch(/eslint|prettier/i);
		});
	});

	describe("options", () => {
		const generate = (husky: Record<string, string | string[]>, testRunner?: "jest" | "vitest") =>
			plugin.generate(makeContext({ modules: ["husky"], moduleOptions: { husky }, testRunner }));

		it("installs only what the chosen hooks run", async () => {
			const { files, packages } = await generate({ hooks: ["pre-push"] }, "vitest");
			const hooks = files.filter((f) => f.path === ".husky");

			expect(hooks.map((f) => f.name)).toEqual(["pre-push"]);
			expect(hooks[0].content).toBe("yarn run build\nyarn run test --passWithNoTests");
			expect(packages.map((p) => p.name)).toEqual(["husky"]);
		});

		it("follows the chosen commit convention", async () => {
			const { files, packages } = await generate({ hooks: ["commit-msg"], convention: "conventional" });

			expect(files.find((f) => f.name === ".commitlintrc.json")!.content).toContain("@commitlint/config-conventional");
			expect(packages.map((p) => p.name)).not.toContain("@commitlint/config-angular");
		});
	});
});
