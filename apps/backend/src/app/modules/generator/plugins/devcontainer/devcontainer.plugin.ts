import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { DOCKER_CONTRIBUTIONS_STATE, type DockerContribution } from "../../core/docker-contributions.js";
import { appEnvironment, composeProjectName, uniqueServices } from "../docker/templates/index.js";
import { DEVCONTAINER_USAGE, devcontainerComposeTemplate, devcontainerTemplate } from "./templates/index.js";

/**
 * Dev Container Plugin - opens the project in a container with Node.js and the extensions of its tools
 *
 * - .devcontainer/devcontainer.json
 * - .devcontainer/compose.yml, with Docker: a workspace container beside the services of docker-compose.yml
 */
@Plugin({
	name: "devcontainer",
	displayName: "Dev Container",
	description: "Development container with Node.js, the editor extensions and the services of docker-compose.yml",
	priority: 40
})
export class DevcontainerPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("devcontainer") ?? false;
	}

	protected onGenerate(): void {
		this.addUsage(DEVCONTAINER_USAGE);
	}

	/** The services and variables come from what every plugin declared with `addDocker()` */
	protected onAfterGenerate(): void {
		const contributions = this.getState<DockerContribution[]>(DOCKER_CONTRIBUTIONS_STATE) ?? [];
		const options = {
			projectName: composeProjectName(this.projectName),
			nodeVersion: this.nodeVersion,
			packageManager: this.packageManager,
			linterFormatter: this.linterFormatter,
			testRunner: this.testRunner,
			prisma: this.hasModule("nestjs-prisma") || this.hasModule("prisma-standalone"),
			docker: this.withDocker
				? { services: uniqueServices(contributions), environment: appEnvironment(contributions) }
				: undefined
		};
		for (const file of [devcontainerTemplate(options), devcontainerComposeTemplate(options)]) {
			if (file) this.ctx.files.set(`${file.path}/${file.name}`, file);
		}
	}
}
