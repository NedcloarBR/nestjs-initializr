import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import {
	COMMIT_CONVENTIONS,
	type CommitConvention,
	HUSKY_HOOKS,
	type HuskyHook,
	huskyConfigTemplates,
	huskyHooksTemplates
} from "./templates/index.js";

/**
 * Husky Plugin - Generates Git hooks configuration
 *
 * This plugin creates:
 * - .husky/pre-commit (runs lint-staged)
 * - .husky/commit-msg (runs commitlint)
 * - .husky/pre-push (runs the build and the tests)
 * - .commitlintrc.json (commitlint configuration)
 * - .lintstagedrc.json (lint-staged configuration based on linter/formatter)
 */
@Plugin({
	name: "husky",
	displayName: "Husky",
	description: "Git hooks with lint-staged and commitlint for code quality",
	priority: 200, // Low priority - runs after linter/formatter is configured
	options: {
		hooks: { multiple: true, values: HUSKY_HOOKS, default: ["pre-commit", "commit-msg"] },
		convention: { values: COMMIT_CONVENTIONS, default: "angular" }
	}
})
export class HuskyPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("husky") ?? false;
	}

	protected onGenerate(): void {
		const chosen = this.getOption<HuskyHook[]>("hooks");
		const convention = this.getOption<CommitConvention>("convention");
		const hooks = huskyHooksTemplates(this.packageManager, Boolean(this.testRunner));
		const configs = huskyConfigTemplates(this.linterFormatter, convention);

		for (const name of chosen) {
			const hook = hooks[name];
			this.createFile(hook.name, hook.path, hook.content);
		}
		this.addDevPkg("husky");

		if (chosen.includes("pre-commit")) {
			this.createFile(configs.lintStaged.name, configs.lintStaged.path, configs.lintStaged.content);
			this.addDevPkg("lint-staged");
		}
		if (chosen.includes("commit-msg")) {
			this.createFile(configs.commitlint.name, configs.commitlint.path, configs.commitlint.content);
			this.addDevPkg("@commitlint/cli");
			this.addDevPkg(`@commitlint/config-${convention}`);
		}

		this.addScript("prepare", "husky");
	}
}
