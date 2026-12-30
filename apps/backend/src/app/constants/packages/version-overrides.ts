import type { NestVersion, NodeVersion } from "../nest-versions.js";
import type { DEV_NPM_DEPENDENCIES, NPM_DEPENDENCIES } from "./npm-packages.js";

type PackageKey = keyof typeof NPM_DEPENDENCIES | keyof typeof DEV_NPM_DEPENDENCIES;
type VersionOverrides = Partial<Record<PackageKey, string>>;

/**
 * Versions that differ from the baseline catalog (NestJS 11) for each NestJS major.
 * Both track current releases; NODE_VERSION_OVERRIDES holds back the ones that dropped a Node.js version.
 */
export const NEST_VERSION_OVERRIDES: Record<NestVersion, VersionOverrides> = {
	"11": {},
	"12": {
		"@nestjs/common": "^12.7.3",
		"@nestjs/core": "^12.7.3",
		"@nestjs/platform-express": "^12.7.3",
		"@nestjs/platform-fastify": "^12.7.3",
		"@nestjs/testing": "^12.7.3",
		"@nestjs/cli": "^12.0.15",
		"@nestjs/schematics": "^12.0.17",
		"@nestjs/config": "^12.1.1",
		"@nestjs/swagger": "^12.1.3",
		"@nestjs/terminus": "^12.2.1",
		"@nestjs/schedule": "^12.0.4",
		"@nestjs/graphql": "^14.2.2",
		"@nestjs/apollo": "^14.2.2",
		"@nestjs/mercurius": "^14.2.2",
		necord: "^7.1.1",
		"@necord/localization": "^5.0.0",
		"@necord/pagination": "^3.0.0",
		"@necord/lavalink": "^2.0.1",
		"@nedcloarbr/nestjs-toolkit": "^2.3.0",
		typescript: "^6.0.3",
		"@nestjs/typeorm": "^12.0.3",
		"@nestjs/sequelize": "^12.0.1",
		"@nestjs/mongoose": "^12.0.2",
		"@nestjs/cache-manager": "^12.0.5",
		"@nestjs/bullmq": "^12.0.2",
		"@nestjs/event-emitter": "^12.0.3",
		"@nestjs/cqrs": "^12.1.3",
		"@nestjs/websockets": "^12.7.3",
		"@nestjs/platform-socket.io": "^12.7.3",
		"@nestjs/platform-ws": "^12.7.3",
		"@nestjs/microservices": "^12.7.3",
		"@nestjs/serve-static": "^12.1.1",
		"@nestjs/elasticsearch": "^12.0.1",
		fastify: "5.12.10",
		"socket.io": "4.8.4"
	}
};

/**
 * Overrides by the project's Node.js version, applied after NEST_VERSION_OVERRIDES:
 * `@types/node` follows the runtime, and packages whose newest releases dropped a runtime are capped.
 */
export const NODE_VERSION_OVERRIDES: Record<NodeVersion, VersionOverrides> = {
	// nestjs-i18n 10.7+, @scalar/nestjs-api-reference 1.1+, @elastic/elasticsearch 9.5+ and
	// amqp-connection-manager 5.0.1+ and @nats-io/transport-node 3.5+ require Node.js 22;
	// better-sqlite3 12.10+ ships no binaries for Node.js 20; nestjs-cls 7 (and its transactional plugin 4,
	// adapters 2), helmet 9, Vitest 5, commitlint 21 and lint-staged 17 require Node.js 22;
	// ESLint 10 needs 20.19, and NestJS 11 projects accept 20.0
	"20": {
		"@types/node": "^20.19.0",
		"nestjs-i18n": "~10.6.0",
		"@scalar/nestjs-api-reference": "~1.0.2",
		"better-sqlite3": "~12.9.0",
		"@elastic/elasticsearch": "~9.4.3",
		"amqp-connection-manager": "~5.0.0",
		"@nats-io/transport-node": "~3.4.0",
		"nestjs-cls": "^6.3.1",
		"@nestjs-cls/transactional": "^3.3.1",
		"@nestjs-cls/transactional-adapter-typeorm": "^1.4.1",
		helmet: "^8.3.1",
		vitest: "^4.1.12",
		"@vitest/ui": "^4.1.12",
		"@vitest/coverage-v8": "^4.1.12",
		"@commitlint/cli": "^20.5.3",
		"@commitlint/config-angular": "^20.5.3",
		"@commitlint/config-conventional": "^20.5.3",
		eslint: "^9.39.5",
		"@eslint/js": "^9.39.5",
		"lint-staged": "^16.4.0"
	},
	"22": { "@types/node": "^22.12.0" },
	"24": { "@types/node": "^24.0.0" }
};

const APOLLO_5 = "@nestjs/apollo 14 accepts only Apollo Server 5";

/**
 * Packages the newest NestJS major keeps below their latest release on purpose, with the reason.
 * The generator packages report lists them apart from the updates to act on; remove an entry once its reason is gone.
 */
export const VERSION_CAPS: Partial<Record<PackageKey, string>> = {
	typescript: "TypeScript 7 (native port) does not ship the JavaScript compiler API @nestjs/cli builds with",
	"ts-loader": "version 10 needs TypeScript 7, and @nestjs/cli accepts only 9",
	"@nestjs/axios": "only NestJS 11 projects use it (12 has @nestjs/http-client), so it stays on the 11-era major",
	keyv: "cache-manager 7 depends on keyv 5",
	"@keyv/redis": "@keyv/redis 6 requires keyv 6, which cache-manager 7 does not use",
	"better-sqlite3": "@prisma/adapter-better-sqlite3 and @nestwhats/platform-baileys accept only 12",
	prisma: "@prisma/client and its adapters have no version 8 yet, and nestjs-prisma accepts up to 7",
	graphql: "Apollo Server 5 and @nestjs/mercurius accept only graphql 16",
	"@fastify/static": "@nestjs/swagger accepts up to version 10",
	"@apollo/server": APOLLO_5,
	"@as-integrations/express5": APOLLO_5,
	fastify: "@nestjs/platform-fastify depends on this exact version",
	"socket.io": "@nestjs/platform-socket.io depends on this exact version"
};
