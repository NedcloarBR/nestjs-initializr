import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { DOCKER_CONTRIBUTIONS_STATE, type DockerContribution } from "../../core/docker-contributions.js";
import { INSTRUMENTATION_NODE_ARGS, INSTRUMENTATIONS_STATE } from "../../core/instrumentation.js";
import { YARN_RELEASE_STATE } from "../../core/yarn-release.js";
import {
	composeDevTemplate,
	createDockerComposeTemplate,
	createDockerfileTemplate,
	createDockerIgnoreTemplate,
	dockerScripts
} from "./templates/index.js";

/**
 * Docker Plugin - Generates Docker configuration files
 *
 * This plugin creates:
 * - docker/app/Dockerfile (with proper package manager commands) and its Dockerfile.dockerignore
 * - docker-compose.yml, and docker-compose.dev.yml for development inside the container
 */
@Plugin({
	name: "docker",
	displayName: "Docker",
	description: "Docker configuration: docker/app/Dockerfile, docker-compose.yml and docker-compose.dev.yml",
	priority: 100
})
export class DockerPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.docker ?? false;
	}

	protected onGenerate(): void {
		for (const file of [createDockerIgnoreTemplate(), composeDevTemplate])
			this.createFile(file.name, file.path, file.content);
		for (const { name, command } of dockerScripts(this.hasModule("repl"))) this.addScript(name, command);
	}

	/** Both files depend on what the other plugins declared with `addDocker()` */
	protected onAfterGenerate(): void {
		const yarnRelease = this.getState<string>(YARN_RELEASE_STATE);
		const contributions = [
			...(this.getState<DockerContribution[]>(DOCKER_CONTRIBUTIONS_STATE) ?? []),
			...(this.getState(INSTRUMENTATIONS_STATE) ? [{ nodeArguments: INSTRUMENTATION_NODE_ARGS }] : []),
			// yarnPath in .yarnrc.yml points at it, so the install needs it before anything else
			...(yarnRelease ? [{ installFiles: [".yarn/releases"] }] : [])
		];
		const files = [
			createDockerfileTemplate(this.nodeVersion, this.packageManager, contributions),
			createDockerComposeTemplate(this.projectName, contributions)
		];
		for (const file of files) this.ctx.files.set(`${file.path}/${file.name}`, file);
	}
}
