import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { ENV, SERVICE_PORTS } from "../../../../../constants/generated-services.js";
import { COMPOSE_HARDENING, COMPOSE_LOGGING, type ComposeService } from "../../../core/docker-contributions.js";
import type { UsageNote } from "../../../core/usage-notes.js";

/** Global client of the project, like the one of Redis */
export const ELASTICSEARCH_DIR = "src/database/elasticsearch";

const port = SERVICE_PORTS.elasticsearch;

/**
 * Single node with security on and plain HTTP, reachable only from the host and the compose network.
 * The image already runs as uid 1000; the entrypoint writes the keystore into config, so that stays writable
 */
export const elasticsearchService: ComposeService = {
	name: "elasticsearch",
	volumes: ["elasticsearch-data"],
	definition: `
    image: elasticsearch:9.6.0
    restart: unless-stopped
${COMPOSE_HARDENING}
    ports:
      - "127.0.0.1:\${${ENV.elasticsearchPort}:-${port}}:${port}"
    environment:
      discovery.type: single-node
      ELASTIC_PASSWORD: \${${ENV.elasticsearchPassword}:?set ${ENV.elasticsearchPassword} in .env}
      xpack.security.enabled: "true"
      xpack.security.http.ssl.enabled: "false"
      xpack.security.transport.ssl.enabled: "false"
      ES_JAVA_OPTS: -Xms512m -Xmx512m
    volumes:
      - elasticsearch-data:/usr/share/elasticsearch/data
    healthcheck:
      test: ["CMD-SHELL", "curl -fs -u \\"elastic:$$ELASTIC_PASSWORD\\" 'localhost:${port}/_cluster/health?wait_for_status=yellow&timeout=5s' > /dev/null"]
      interval: 10s
      timeout: 10s
      start_period: 60s
      retries: 10
    mem_limit: 1536m
    pids_limit: 500
${COMPOSE_LOGGING}`
};

export const elasticsearchUrl = (password: string, host: string) => `http://elastic:${password}@${host}:${port}`;

export function elasticsearchModuleTemplate(withConfig: boolean): GeneratedFile {
	return {
		name: "elasticsearch.module.ts",
		path: ELASTICSEARCH_DIR,
		content: `
import { Global, Module } from "@nestjs/common";
import { ElasticsearchModule } from "@nestjs/elasticsearch";
${withConfig ? 'import { type ElasticsearchConfig, elasticsearchConfig } from "@/config";' : ""}

/** Global, so any provider injects ElasticsearchService: ElasticsearchModule has no isGlobal of its own */
@Global()
@Module({
  imports: [
    ElasticsearchModule.registerAsync({
      ${
				withConfig
					? "inject: [elasticsearchConfig.KEY],\n      useFactory: (config: ElasticsearchConfig) => ({ node: config.url })"
					: `useFactory: () => ({ node: process.env.${ENV.elasticsearchUrl} })`
			}
    })
  ],
  exports: [ElasticsearchModule]
})
export class ElasticsearchDatabaseModule {}
`.trim()
	};
}

export const ELASTICSEARCH_USAGE: UsageNote = {
	title: "Elasticsearch",
	text: "Inject the client anywhere.",
	code: `
import { Injectable } from "@nestjs/common";
import { ElasticsearchService } from "@nestjs/elasticsearch";

@Injectable()
export class ArticlesSearch {
  public constructor(private readonly elasticsearch: ElasticsearchService) {}

  public async find(text: string) {
    const { hits } = await this.elasticsearch.search({ index: "articles", query: { match: { title: text } } });
    return hits.hits;
  }
}`
};
