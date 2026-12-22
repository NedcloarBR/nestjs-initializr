import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { ENV, SERVICE_PORTS } from "../../../../constants/generated-services.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { randomSecret } from "../../core/env-secrets.js";
import { urlConfigNamespace } from "../database/sql-orm-base.js";
import {
	ELASTICSEARCH_DIR,
	ELASTICSEARCH_USAGE,
	elasticsearchModuleTemplate,
	elasticsearchService,
	elasticsearchUrl
} from "./templates/index.js";

/**
 * Elasticsearch Plugin - search with @nestjs/elasticsearch
 *
 * ElasticsearchService is global; needs Docker for the container, or an ELASTICSEARCH_URL of your own
 */
@Plugin({
	name: "elasticsearch",
	displayName: "Elasticsearch",
	description: "Full-text search with Elasticsearch, in a container of its own",
	priority: 400
})
export class ElasticsearchPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("elasticsearch") ?? false;
	}

	protected onGenerate(): void {
		this.addPkg("@nestjs/elasticsearch");
		this.addPkg("@elastic/elasticsearch");
		const password = randomSecret("elasticsearch");
		this.appendEnv([
			`${ENV.elasticsearchUrl}=${elasticsearchUrl(password, "localhost")}`,
			`${ENV.elasticsearchPort}=${SERVICE_PORTS.elasticsearch}`,
			`${ENV.elasticsearchPassword}=${password}`
		]);
		this.addDocker({
			environment: [`${ENV.elasticsearchUrl}=${elasticsearchUrl(`\${${ENV.elasticsearchPassword}}`, "elasticsearch")}`],
			service: elasticsearchService
		});
		if (this.withConfig) this.addConfigNamespace(urlConfigNamespace("elasticsearch", ENV.elasticsearchUrl));

		const module = elasticsearchModuleTemplate(this.withConfig);
		this.createFile(module.name, module.path, module.content);
		this.addUsage(ELASTICSEARCH_USAGE);
		this.setConstants({ import: "ElasticsearchDatabaseModule", from: `${ELASTICSEARCH_DIR}/elasticsearch.module` });
	}
}
