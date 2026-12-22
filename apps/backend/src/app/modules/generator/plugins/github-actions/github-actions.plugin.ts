import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import {
	ciWorkflowTemplate,
	dependabotTemplate,
	GITHUB_ACTIONS_USAGE,
	GITHUB_WORKFLOWS,
	type GithubWorkflow
} from "./templates/index.js";

/**
 * GitHub Actions Plugin - CI of the project and Dependabot
 *
 * - .github/workflows/ci.yml: install from the lockfile, lint, build and unit tests, plus the Docker image
 * - .github/dependabot.yml: weekly updates of the packages, the actions and the images
 */
@Plugin({
	name: "github-actions",
	displayName: "GitHub Actions",
	description: "CI workflow (lint, build, tests and Docker image) and Dependabot updates",
	priority: 40,
	options: {
		workflows: { multiple: true, values: GITHUB_WORKFLOWS, default: ["ci", "dependabot"] }
	}
})
export class GithubActionsPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("github-actions") ?? false;
	}

	protected onGenerate(): void {
		const workflows = this.getOption<GithubWorkflow[]>("workflows");
		const ci = workflows.includes("ci");

		if (ci) {
			const workflow = ciWorkflowTemplate({
				packageManager: this.packageManager,
				nodeVersion: this.nodeVersion,
				lint: Boolean(this.linterFormatter),
				testRunner: this.testRunner,
				docker: this.withDocker
			});
			this.createFile(workflow.name, workflow.path, workflow.content);
			this.addUsage(GITHUB_ACTIONS_USAGE);
		}
		if (workflows.includes("dependabot")) {
			const dependabot = dependabotTemplate({ ci, docker: this.withDocker });
			this.createFile(dependabot.name, dependabot.path, dependabot.content);
		}
	}
}
