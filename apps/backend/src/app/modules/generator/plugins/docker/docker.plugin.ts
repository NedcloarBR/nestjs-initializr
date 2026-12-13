import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { DOCKER_CONTRIBUTIONS_STATE, type DockerContribution } from "../../core/docker-contributions.js";
import {
	createDockerComposeTemplate,
	createDockerfileTemplate,
	createDockerIgnoreTemplate
} from "./templates/index.js";

/**
 * Docker Plugin - Generates Docker configuration files
 *
 * This plugin creates:
 * - Dockerfile (with proper package manager commands)
 * - docker-compose.yml
 * - .dockerignore
 */
@Plugin({
	name: "docker",
	displayName: "Docker",
	description: "Docker configuration with Dockerfile, docker-compose.yml, and .dockerignore",
	priority: 100
})
export class DockerPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.docker ?? false;
	}

	protected onGenerate(): void {
		const dockerIgnore = createDockerIgnoreTemplate();
		this.createFile(dockerIgnore.name, dockerIgnore.path, dockerIgnore.content);
	}

	/** Both files depend on what the other plugins declared with `addDocker()` */
	protected onAfterGenerate(): void {
		const contributions = this.getState<DockerContribution[]>(DOCKER_CONTRIBUTIONS_STATE) ?? [];
		const files = [
			createDockerfileTemplate(this.nodeVersion, this.packageManager, contributions),
			createDockerComposeTemplate(this.projectName, contributions)
		];
		for (const file of files) this.ctx.files.set(`${file.path}/${file.name}`, file);
	}
}
