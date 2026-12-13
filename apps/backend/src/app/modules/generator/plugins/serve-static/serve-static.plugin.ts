import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { PUBLIC_FOLDER, STATIC_DIR, serveStaticFiles } from "./templates/index.js";

/**
 * Serve Static Plugin - serves the public folder (a SPA, for instance) with @nestjs/serve-static
 *
 * The API keeps its prefix; every other path falls back to public/index.html, for client-side routing
 */
@Plugin({
	name: "serve-static",
	displayName: "Serve Static",
	description: "Serves the files of the public folder, such as a single-page app",
	priority: 400
})
export class ServeStaticPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("serve-static") ?? false;
	}

	protected onGenerate(): void {
		this.addPkg("@nestjs/serve-static");
		if (this.isFastify) this.addPkg("@fastify/static");
		this.addDocker({ runtimeFiles: [PUBLIC_FOLDER] });

		const files = serveStaticFiles({
			fastify: this.isFastify,
			withConfig: this.withConfig,
			projectName: this.projectName
		});
		for (const file of files) this.createFile(file.name, file.path, file.content);
		this.setConstants({ import: "StaticModule", from: `${STATIC_DIR}/static.module` });
	}
}
