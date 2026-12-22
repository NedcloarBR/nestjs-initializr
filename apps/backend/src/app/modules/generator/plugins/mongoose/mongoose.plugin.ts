import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { ENV, SERVICE_PORTS } from "../../../../constants/generated-services.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { randomSecret } from "../../core/env-secrets.js";
import { mongoConfigNamespace, mongooseOptionsTemplate, mongoService, mongoUrl } from "./templates/index.js";

/**
 * Mongoose Plugin - MongoDB with @nestjs/mongoose
 *
 * Needs Docker for the MongoDB container, or a MONGODB_URL of a server of your own
 */
@Plugin({
	name: "mongoose",
	displayName: "Mongoose",
	description: "MongoDB with Mongoose, in a hardened MongoDB container",
	priority: 800
})
export class MongoosePlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("mongoose") ?? false;
	}

	protected onGenerate(): void {
		const password = randomSecret("mongodb");
		this.appendEnv([
			`${ENV.mongodbUrl}=${mongoUrl(`app:${password}`, "localhost")}`,
			`${ENV.mongodbPort}=${SERVICE_PORTS.mongodb}`,
			`${ENV.mongodbUsername}=app`,
			`${ENV.mongodbPassword}=${password}`
		]);
		if (this.withConfig) this.addConfigNamespace(mongoConfigNamespace);
		this.addDocker({
			environment: [
				`${ENV.mongodbUrl}=${mongoUrl(`\${${ENV.mongodbUsername}}:\${${ENV.mongodbPassword}}`, "mongodb")}`
			],
			service: mongoService
		});

		const options = mongooseOptionsTemplate(this.withConfig);
		this.createFile(options.name, options.path, options.content);

		this.addPkg("@nestjs/mongoose");
		this.addPkg("mongoose");

		this.setConstants({
			import: "MongooseModule",
			package: "@nestjs/mongoose",
			importArray: "MongooseModule.forRootAsync(mongooseOptions)",
			uses: [{ name: "mongooseOptions", from: "src/config/mongoose.options" }]
		});
	}
}
