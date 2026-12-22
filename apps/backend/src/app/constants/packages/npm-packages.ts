export const NPM_DEPENDENCIES = {
	// Must match the exact version @nestjs/platform-fastify pins: with a second copy installed,
	// registering any Fastify plugin fails to compile
	fastify: {
		name: "fastify",
		version: "5.12.8"
	},
	"@nestjs/platform-fastify": {
		name: "@nestjs/platform-fastify",
		version: "^11.2.14"
	},
	express: {
		name: "express",
		version: "^5.3.0"
	},
	"@nestjs/platform-express": {
		name: "@nestjs/platform-express",
		version: "^11.2.14"
	},
	"@nestjs/platform-node": {
		name: "@nestjs/platform-node",
		version: "^12.7.3"
	},
	"@nestjs/common": {
		name: "@nestjs/common",
		version: "^11.2.14"
	},
	"@nestjs/core": {
		name: "@nestjs/core",
		version: "^11.2.14"
	},
	"reflect-metadata": {
		name: "reflect-metadata",
		version: "^0.2.2"
	},
	rxjs: {
		name: "rxjs",
		version: "^7.8.2"
	},
	"@nestjs/config": {
		name: "@nestjs/config",
		version: "^4.0.4"
	},
	"class-validator": {
		name: "class-validator",
		version: "^0.15.1"
	},
	"class-transformer": {
		name: "class-transformer",
		version: "^0.5.1"
	},
	"@fastify/helmet": {
		name: "@fastify/helmet",
		version: "^13.2.1"
	},
	helmet: {
		name: "helmet",
		version: "^9.0.0"
	},
	"@nestjs/swagger": {
		name: "@nestjs/swagger",
		version: "^11.4.8"
	},
	"@scalar/nestjs-api-reference": {
		name: "@scalar/nestjs-api-reference",
		version: "^1.2.51"
	},
	"@fastify/static": {
		name: "@fastify/static",
		version: "^10.1.12"
	},
	compression: {
		name: "compression",
		version: "^1.8.2"
	},
	"@fastify/compress": {
		name: "@fastify/compress",
		version: "^9.4.2"
	},
	necord: {
		name: "necord",
		version: "^6.14.0"
	},
	"discord.js": {
		name: "discord.js",
		version: "^14.28.1"
	},
	"@necord/localization": {
		name: "@necord/localization",
		version: "^4.0.2"
	},
	"@necord/pagination": {
		name: "@necord/pagination",
		version: "^2.2.0"
	},
	"@necord/lavalink": {
		name: "@necord/lavalink",
		version: "^1.3.0"
	},
	"lavalink-client": {
		name: "lavalink-client",
		version: "^2.11.2"
	},
	nestwhats: {
		name: "nestwhats",
		version: "^4.2.0"
	},
	"@nestwhats/platform-whatsapp-web.js": {
		name: "@nestwhats/platform-whatsapp-web.js",
		version: "^1.1.0"
	},
	"@nestwhats/platform-baileys": {
		name: "@nestwhats/platform-baileys",
		version: "^2.2.0"
	},
	"@nestwhats/dashboard": {
		name: "@nestwhats/dashboard",
		version: "^3.2.0"
	},
	"@nestwhats/webhook": {
		name: "@nestwhats/webhook",
		version: "^1.0.1"
	},
	"@nestwhats/locale": {
		name: "@nestwhats/locale",
		version: "^2.0.1"
	},
	baileys: {
		name: "baileys",
		version: "^7.2.4"
	},
	"whatsapp-web.js": {
		name: "whatsapp-web.js",
		version: "^1.34.8"
	},
	"@nestjs/mercurius": {
		name: "@nestjs/mercurius",
		version: "^13.4.5"
	},
	mercurius: {
		name: "mercurius",
		version: "^16.14.3"
	},
	"@nestjs/graphql": {
		name: "@nestjs/graphql",
		version: "^13.4.5"
	},
	"@nestjs/apollo": {
		name: "@nestjs/apollo",
		version: "^13.4.5"
	},
	"@apollo/server": {
		name: "@apollo/server",
		version: "^5.5.5"
	},
	graphql: {
		name: "graphql",
		version: "^16.15.0"
	},
	"@as-integrations/fastify": {
		name: "@as-integrations/fastify",
		version: "^3.1.0"
	},
	"@as-integrations/express5": {
		name: "@as-integrations/express5",
		version: "^1.1.2"
	},
	"nestjs-i18n": {
		name: "nestjs-i18n",
		version: "^10.8.5"
	},
	"@nedcloarbr/nestjs-toolkit": {
		name: "@nedcloarbr/nestjs-toolkit",
		version: "^1.3.4"
	},
	dotenv: {
		name: "dotenv",
		version: "^18.0.10"
	},
	"nestjs-prisma": {
		name: "nestjs-prisma",
		version: "^0.27.0"
	},
	"@prisma/client": {
		name: "@prisma/client",
		version: "^7.10.1"
	},
	"@prisma/adapter-mariadb": {
		name: "@prisma/adapter-mariadb",
		version: "^7.10.1"
	},
	"@prisma/adapter-mssql": {
		name: "@prisma/adapter-mssql",
		version: "^7.10.1"
	},
	"@prisma/adapter-better-sqlite3": {
		name: "@prisma/adapter-better-sqlite3",
		version: "^7.10.1"
	},
	"@prisma/adapter-pg": {
		name: "@prisma/adapter-pg",
		version: "^7.10.1"
	},
	pg: {
		name: "pg",
		version: "^8.23.1"
	},
	"@nestjs/terminus": {
		name: "@nestjs/terminus",
		version: "^11.1.1"
	},
	"@nestjs/throttler": {
		name: "@nestjs/throttler",
		version: "^6.8.0"
	},
	"@nestjs/schedule": {
		name: "@nestjs/schedule",
		version: "^6.1.3"
	},
	"nestjs-pino": {
		name: "nestjs-pino",
		version: "^5.3.2"
	},
	"nest-winston": {
		name: "nest-winston",
		version: "^2.0.0"
	},
	winston: {
		name: "winston",
		version: "^3.19.0"
	},
	"@opentelemetry/winston-transport": {
		name: "@opentelemetry/winston-transport",
		version: "^0.35.1"
	},
	pino: {
		name: "pino",
		version: "^10.4.0"
	},
	"pino-http": {
		name: "pino-http",
		version: "^11.0.0"
	},
	"@nestjs/i18n": {
		name: "@nestjs/i18n",
		version: "^1.0.0"
	},
	"@nestjs/http-client": {
		name: "@nestjs/http-client",
		version: "^1.0.0"
	},
	"@nestjs/axios": {
		name: "@nestjs/axios",
		version: "^4.0.1"
	},
	axios: {
		name: "axios",
		version: "^1.22.0"
	},
	"@nestjs/typeorm": {
		name: "@nestjs/typeorm",
		version: "^11.0.3"
	},
	typeorm: {
		name: "typeorm",
		version: "^1.1.4"
	},
	"@nestjs/sequelize": {
		name: "@nestjs/sequelize",
		version: "^11.0.1"
	},
	sequelize: {
		name: "sequelize",
		version: "^6.37.8"
	},
	"sequelize-typescript": {
		name: "sequelize-typescript",
		version: "^2.1.6"
	},
	"@nestjs/mongoose": {
		name: "@nestjs/mongoose",
		version: "^11.0.4"
	},
	mongoose: {
		name: "mongoose",
		version: "^9.13.6"
	},
	mysql2: {
		name: "mysql2",
		version: "^3.27.0"
	},
	mssql: {
		name: "mssql",
		version: "^12.8.9"
	},
	tedious: {
		name: "tedious",
		version: "^20.6.0"
	},
	"better-sqlite3": {
		name: "better-sqlite3",
		version: "^12.11.1"
	},
	sqlite3: {
		name: "sqlite3",
		version: "^6.0.1"
	},
	mariadb: {
		name: "mariadb",
		version: "^3.5.6"
	},
	"pg-hstore": {
		name: "pg-hstore",
		version: "^2.3.4"
	},
	"@nestjs/cache-manager": {
		name: "@nestjs/cache-manager",
		version: "^3.1.3"
	},
	"cache-manager": {
		name: "cache-manager",
		version: "^7.2.12"
	},
	keyv: {
		name: "keyv",
		version: "^5.6.0"
	},
	"@keyv/redis": {
		name: "@keyv/redis",
		version: "^5.1.6"
	},
	"@nestjs/bullmq": {
		name: "@nestjs/bullmq",
		version: "^11.0.5"
	},
	bullmq: {
		name: "bullmq",
		version: "^6.9.0"
	},
	"bullmq-otel": {
		name: "bullmq-otel",
		version: "^2.0.1"
	},
	"@bull-board/api": {
		name: "@bull-board/api",
		version: "^9.14.0"
	},
	"@bull-board/nestjs": {
		name: "@bull-board/nestjs",
		version: "^9.14.0"
	},
	"@bull-board/express": {
		name: "@bull-board/express",
		version: "^9.14.0"
	},
	"@bull-board/fastify": {
		name: "@bull-board/fastify",
		version: "^9.14.0"
	},
	ioredis: {
		name: "ioredis",
		version: "^6.2.0"
	},
	"@nestjs/event-emitter": {
		name: "@nestjs/event-emitter",
		version: "^3.1.0"
	},
	"@nestjs/cqrs": {
		name: "@nestjs/cqrs",
		version: "^11.0.3"
	},
	"@nestjs/websockets": {
		name: "@nestjs/websockets",
		version: "^11.2.14"
	},
	"@nestjs/platform-socket.io": {
		name: "@nestjs/platform-socket.io",
		version: "^11.2.14"
	},
	"@nestjs/platform-ws": {
		name: "@nestjs/platform-ws",
		version: "^11.2.14"
	},
	"@nestjs/microservices": {
		name: "@nestjs/microservices",
		version: "^11.2.14"
	},
	"@nestjs/serve-static": {
		name: "@nestjs/serve-static",
		version: "^5.0.5"
	},
	"@nestjs/elasticsearch": {
		name: "@nestjs/elasticsearch",
		version: "^11.1.0"
	},
	"@elastic/elasticsearch": {
		name: "@elastic/elasticsearch",
		version: "^9.6.1"
	},
	amqplib: {
		name: "amqplib",
		version: "^2.4.4"
	},
	"amqp-connection-manager": {
		name: "amqp-connection-manager",
		version: "^5.0.1"
	},
	// NATS client of NestJS 11; NestJS 12 loads @nats-io/transport-node instead
	nats: {
		name: "nats",
		version: "^2.29.3"
	},
	"@nats-io/transport-node": {
		name: "@nats-io/transport-node",
		version: "^3.5.0"
	},
	kafkajs: {
		name: "kafkajs",
		version: "^2.2.4"
	},
	mqtt: {
		name: "mqtt",
		version: "^5.18.1"
	},
	"@grpc/grpc-js": {
		name: "@grpc/grpc-js",
		version: "^1.14.7"
	},
	"@grpc/proto-loader": {
		name: "@grpc/proto-loader",
		version: "^0.8.1"
	},
	// The exact version @nestjs/platform-socket.io depends on: the gateway only imports its types from it
	"socket.io": {
		name: "socket.io",
		version: "4.8.3"
	},
	"@nestjs/mail": {
		name: "@nestjs/mail",
		version: "^1.0.0"
	},
	"@nestjs/storage": {
		name: "@nestjs/storage",
		version: "^1.0.0"
	},
	"@nestjs/locks": {
		name: "@nestjs/locks",
		version: "^1.0.0"
	},
	"@nestjs/resilience": {
		name: "@nestjs/resilience",
		version: "^1.0.0"
	},
	"@nestjs/idempotency": {
		name: "@nestjs/idempotency",
		version: "^1.0.0"
	},
	"@nestjs/outbox": {
		name: "@nestjs/outbox",
		version: "^1.0.0"
	},
	"@nestjs/workflows": {
		name: "@nestjs/workflows",
		version: "^1.0.0"
	},
	"@nestjs/webhooks": {
		name: "@nestjs/webhooks",
		version: "^1.0.0"
	},
	"@nestjs/drizzle": {
		name: "@nestjs/drizzle",
		version: "^0.0.2"
	},
	"@nestjs/mcp": {
		name: "@nestjs/mcp",
		version: "^1.0.0"
	},
	"@modelcontextprotocol/server": {
		name: "@modelcontextprotocol/server",
		version: "^2.6.0"
	},
	"@nestjs/ai": {
		name: "@nestjs/ai",
		version: "^1.0.0"
	},
	ai: {
		name: "ai",
		version: "^7.1.15"
	},
	"@ai-sdk/anthropic": {
		name: "@ai-sdk/anthropic",
		version: "^4.0.125"
	},
	"@ai-sdk/openai": {
		name: "@ai-sdk/openai",
		version: "^4.0.141"
	},
	"@ai-sdk/google": {
		name: "@ai-sdk/google",
		version: "^4.0.146"
	},
	"@ai-sdk/openai-compatible": {
		name: "@ai-sdk/openai-compatible",
		version: "^3.0.109"
	},
	zod: {
		name: "zod",
		version: "^4.6.7"
	},
	handlebars: {
		name: "handlebars",
		version: "^4.7.10"
	},
	ejs: {
		name: "ejs",
		version: "^7.0.2"
	},
	pug: {
		name: "pug",
		version: "^3.0.4"
	},
	valibot: {
		name: "valibot",
		version: "^1.6.0"
	},
	"@valibot/to-json-schema": {
		name: "@valibot/to-json-schema",
		version: "^1.8.1"
	},
	arktype: {
		name: "arktype",
		version: "^3.0.11"
	},
	"@sentry/nestjs": {
		name: "@sentry/nestjs",
		version: "^11.28.0"
	},
	"@sentry/profiling-node": {
		name: "@sentry/profiling-node",
		version: "^11.28.0"
	},
	"@opentelemetry/api": {
		name: "@opentelemetry/api",
		version: "^1.10.0"
	},
	"@opentelemetry/auto-instrumentations-node": {
		name: "@opentelemetry/auto-instrumentations-node",
		version: "^0.85.0"
	},
	"@opentelemetry/instrumentation": {
		name: "@opentelemetry/instrumentation",
		version: "^0.303.0"
	},
	"@opentelemetry/instrumentation-express": {
		name: "@opentelemetry/instrumentation-express",
		version: "^0.75.0"
	},
	"@opentelemetry/sdk-node": {
		name: "@opentelemetry/sdk-node",
		version: "^0.303.0"
	},
	"@fastify/otel": {
		name: "@fastify/otel",
		version: "^1.0.3"
	},
	"@nestjs/observe": {
		name: "@nestjs/observe",
		version: "^0.3.31"
	},
	"drizzle-orm": {
		name: "drizzle-orm",
		version: "^0.45.4"
	},
	"nestjs-cls": {
		name: "nestjs-cls",
		version: "^7.1.0"
	},
	"@nestjs-cls/transactional": {
		name: "@nestjs-cls/transactional",
		version: "^4.0.4"
	},
	"@nestjs-cls/transactional-adapter-typeorm": {
		name: "@nestjs-cls/transactional-adapter-typeorm",
		version: "^2.0.4"
	},
	"@nestjs/authentication": {
		name: "@nestjs/authentication",
		version: "^1.0.0"
	},
	"@nestjs/authorization": {
		name: "@nestjs/authorization",
		version: "^1.0.0"
	}
};

export const DEV_NPM_DEPENDENCIES = {
	"@nestjs/cli": {
		name: "@nestjs/cli",
		version: "^11.0.24"
	},
	"@nestjs/schematics": {
		name: "@nestjs/schematics",
		version: "^11.1.0"
	},
	"@types/ejs": {
		name: "@types/ejs",
		version: "^3.1.5"
	},
	"@types/pug": {
		name: "@types/pug",
		version: "^2.0.10"
	},
	"@types/compression": {
		name: "@types/compression",
		version: "^1.8.1"
	},
	"@types/express": {
		name: "@types/express",
		version: "^5.0.6"
	},
	"@types/node": {
		name: "@types/node",
		version: "^22.20.8"
	},
	globals: {
		name: "globals",
		version: "^17.15.0"
	},
	"source-map-support": {
		name: "source-map-support",
		version: "^0.5.21"
	},
	"ts-loader": {
		name: "ts-loader",
		version: "^9.6.2"
	},
	"ts-node": {
		name: "ts-node",
		version: "^10.9.2"
	},
	"tsconfig-paths": {
		name: "tsconfig-paths",
		version: "^4.2.0"
	},
	typescript: {
		name: "typescript",
		version: "^5.9.3"
	},
	"@swc/cli": {
		name: "@swc/cli",
		version: "^0.8.2"
	},
	"@swc/core": {
		name: "@swc/core",
		version: "^1.16.31"
	},
	// The minor @nedcloarbr/biome-config targets: each one moves rules it configures out of nursery
	"@biomejs/biome": {
		name: "@biomejs/biome",
		version: "~2.6.11"
	},
	"@nedcloarbr/biome-config": {
		name: "@nedcloarbr/biome-config",
		version: "^2.3.0"
	},
	"@eslint/eslintrc": {
		name: "@eslint/eslintrc",
		version: "^3.3.7"
	},
	"@eslint/js": {
		name: "@eslint/js",
		version: "^10.0.1"
	},
	eslint: {
		name: "eslint",
		version: "^10.17.0"
	},
	"eslint-config-prettier": {
		name: "eslint-config-prettier",
		version: "^10.2.0"
	},
	"eslint-plugin-prettier": {
		name: "eslint-plugin-prettier",
		version: "^5.5.7"
	},
	oxlint: {
		name: "oxlint",
		version: "^1.98.0"
	},
	"oxlint-tsgolint": {
		name: "oxlint-tsgolint",
		version: "^7.1.2000"
	},
	prettier: {
		name: "prettier",
		version: "^3.10.3"
	},
	"typescript-eslint": {
		name: "typescript-eslint",
		version: "^8.76.0"
	},
	"@nestjs/testing": {
		name: "@nestjs/testing",
		version: "^11.2.14"
	},
	jest: {
		name: "jest",
		version: "^30.5.2"
	},
	"@jest/globals": {
		name: "@jest/globals",
		version: "^30.5.2"
	},
	"@types/jest": {
		name: "@types/jest",
		version: "^30.0.0"
	},
	supertest: {
		name: "supertest",
		version: "^7.3.2"
	},
	"@types/supertest": {
		name: "@types/supertest",
		version: "^7.2.1"
	},
	"ts-jest": {
		name: "ts-jest",
		version: "^29.4.15"
	},
	vitest: {
		name: "vitest",
		version: "^5.1.2"
	},
	vite: {
		name: "vite",
		version: "^8.4.4"
	},
	"unplugin-swc": {
		name: "unplugin-swc",
		version: "^2.0.0"
	},
	"@vitest/ui": {
		name: "@vitest/ui",
		version: "^5.1.2"
	},
	"@vitest/coverage-v8": {
		name: "@vitest/coverage-v8",
		version: "^5.1.2"
	},
	husky: {
		name: "husky",
		version: "^9.1.7"
	},
	"@commitlint/cli": {
		name: "@commitlint/cli",
		version: "^21.3.0"
	},
	"@commitlint/config-conventional": {
		name: "@commitlint/config-conventional",
		version: "^21.3.0"
	},
	"@commitlint/config-angular": {
		name: "@commitlint/config-angular",
		version: "^21.3.0"
	},
	"lint-staged": {
		name: "lint-staged",
		version: "^17.7.0"
	},
	prisma: {
		name: "prisma",
		version: "^7.10.1"
	},
	"@types/pg": {
		name: "@types/pg",
		version: "^8.23.1"
	},
	"drizzle-kit": {
		name: "drizzle-kit",
		version: "^0.31.11"
	},
	"@types/better-sqlite3": {
		name: "@types/better-sqlite3",
		version: "^9.6.0"
	},
	"pino-pretty": {
		name: "pino-pretty",
		version: "^13.2.0"
	}
};
