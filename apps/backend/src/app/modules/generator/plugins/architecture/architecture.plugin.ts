import { Plugin } from "../../../../common/index.js";
import type { GeneratedFile, GeneratorContext } from "../../../../common/interfaces/index.js";
import { ARCHITECTURE_PLUGIN, DEFAULT_ARCHITECTURE } from "../../../../constants/architectures.js";
import { applyArchitecture, renameTopFolders } from "../../core/architecture.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { architectureUsage } from "./templates/index.js";

/** `/src/app/app.module.ts` for every file, whatever folder it is in */
const absolute = (key: string) => `/${key.replace(/^\//, "")}`;

function toFile(target: string, content: string): [key: string, file: GeneratedFile] {
	const folder = target.slice(1, target.lastIndexOf("/"));
	const name = target.slice(target.lastIndexOf("/") + 1);
	return [`${folder}/${name}`, { name, path: folder, content }];
}

/**
 * Feature modules, Hexagonal or Clean Architecture. Templates write every module flat; after every other plugin ran
 * (lowest priority) the files move to the folders of their role and the imports follow them
 */
@Plugin({
	name: ARCHITECTURE_PLUGIN,
	displayName: "Architecture",
	description: "Organizes the modules as feature modules, Hexagonal or Clean Architecture",
	priority: 0
})
export class ArchitecturePlugin extends BasePlugin {
	/** The API always sends one (feature modules by default); without it, as in the tests of other plugins, files stay flat */
	shouldActivate({ metadata }: GeneratorContext): boolean {
		return Boolean(metadata.architecture);
	}

	protected onGenerate(): void {
		this.addUsage(architectureUsage(this.ctx.metadata.architecture ?? DEFAULT_ARCHITECTURE));
	}

	protected onAfterGenerate(): void {
		const architecture = this.ctx.metadata.architecture ?? DEFAULT_ARCHITECTURE;
		const contents = new Map([...this.ctx.files].map(([key, file]) => [absolute(key), file.content]));
		const arranged = applyArchitecture(contents, architecture);
		this.ctx.files.clear();
		for (const [target, content] of arranged) {
			const [key, file] = toFile(target, content);
			this.ctx.files.set(key, file);
		}
		for (const script of this.ctx.scripts) script.command = renameTopFolders(script.command, architecture);
	}
}
