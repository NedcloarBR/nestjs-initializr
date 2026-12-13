export const NPM_DEPENDENCIES = {
	// Must match the exact version @nestjs/platform-fastify pins: with a second copy installed,
	// registering any Fastify plugin fails to compile
	fastify: {
		name: "fastify",
		version: "5.12.8"
	},
	"@nestjs/platform-fastify": {
		name: "@nestjs/platform-fastify",
		version: "^11.0.20"
	},
	express: {
		name: "express",
		version: "^5.1.0"
	},
	"@nestjs/platform-express": {
		name: "@nestjs/platform-express",
		version: "^11.0.20"
	},
	"@nestjs/platform-node": {
		name: "@nestjs/platform-node",
		version: "^12.6.3"
	},
	"@nestjs/common": {
		name: "@nestjs/common",
		version: "^11.0.20"
	},
	"@nestjs/core": {
		name: "@nestjs/core",
		version: "^11.0.20"
	},
	"reflect-metadata": {
		name: "reflect-metadata",
		version: "^0.2.2"
	},
	rxjs: {
		name: "rxjs",
		version: "^7.8.1"
	},
	"@nestjs/config": {
		name: "@nestjs/config",
		version: "^4.0.1"
	},
	"class-validator": {
		name: "class-validator",
		version: "^0.14.1"
	},
	"class-transformer": {
		name: "class-transformer",
		version: "^0.5.1"
	},
	"@fastify/helmet": {
		name: "@fastify/helmet",
		version: "^13.0.1"
	},
	helmet: {
		name: "helmet",
		version: "^8.1.0"
	},
	"@nestjs/swagger": {
		name: "@nestjs/swagger",
		version: "^11.0.7"
	},
	"@scalar/nestjs-api-reference": {
		name: "@scalar/nestjs-api-reference",
		version: "^1.0.2"
	},
	"@fastify/static": {
		name: "@fastify/static",
		version: "^10.1.12"
	},
	compression: {
		name: "compression",
		version: "^1.8.0"
	},
	"@fastify/compress": {
		name: "@fastify/compress",
		version: "^8.0.1"
	},
	necord: {
		name: "necord",
		version: "^6.8.9"
	},
	"discord.js": {
		name: "discord.js",
		version: "^14.19.1"
	},
	"@necord/localization": {
		name: "@necord/localization",
		version: "^4.0.2"
	},
	"@necord/pagination": {
		name: "@necord/pagination",
		version: "^2.0.4"
	},
	"@necord/lavalink": {
		name: "@necord/lavalink",
		version: "^1.1.4"
	},
	"lavalink-client": {
		name: "lavalink-client",
		version: "^2.5.0"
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
		version: "^2.1.0"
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
		version: "^7.2.1"
	},
	"whatsapp-web.js": {
		name: "whatsapp-web.js",
		version: "^1.34.8"
	},
	"@nestjs/mercurius": {
		name: "@nestjs/mercurius",
		version: "^13.1.0"
	},
	mercurius: {
		name: "mercurius",
		version: "^16.13.0"
	},
	"@nestjs/graphql": {
		name: "@nestjs/graphql",
		version: "^13.1.0"
	},
	"@nestjs/apollo": {
		name: "@nestjs/apollo",
		version: "^13.1.0"
	},
	"@apollo/server": {
		name: "@apollo/server",
		version: "^5.5.2"
	},
	graphql: {
		name: "graphql",
		version: "^16.11.0"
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
		version: "^10.5.1"
	},
	"@nedcloarbr/nestjs-toolkit": {
		name: "@nedcloarbr/nestjs-toolkit",
		version: "^1.1.0"
	},
	dotenv: {
		name: "dotenv",
		version: "^17.2.3"
	},
	"nestjs-prisma": {
		name: "nestjs-prisma",
		version: "^0.27.0"
	},
	"@prisma/client": {
		name: "@prisma/client",
		version: "^7.2.0"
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
		version: "^7.2.0"
	},
	pg: {
		name: "pg",
		version: "^8.16.3"
	}
};

export const DEV_NPM_DEPENDENCIES = {
	"@nestjs/cli": {
		name: "@nestjs/cli",
		version: "^11.0.0"
	},
	"@nestjs/schematics": {
		name: "@nestjs/schematics",
		version: "^11.0.0"
	},
	"@types/compression": {
		name: "@types/compression",
		version: "^1.8.1"
	},
	"@types/express": {
		name: "@types/express",
		version: "^5.0.1"
	},
	"@types/node": {
		name: "@types/node",
		version: "^22.13.14"
	},
	globals: {
		name: "globals",
		version: "^15.14.0"
	},
	"source-map-support": {
		name: "source-map-support",
		version: "^0.5.21"
	},
	"ts-loader": {
		name: "ts-loader",
		version: "^9.5.2"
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
		version: "^5.7.3"
	},
	"@swc/cli": {
		name: "@swc/cli",
		version: "^0.6.0"
	},
	"@swc/core": {
		name: "@swc/core",
		version: "^1.10.8"
	},
	// @nedcloarbr/biome-config 2.2 targets Biome 2.5 (2.6 moved rules it configures out of nursery)
	"@biomejs/biome": {
		name: "@biomejs/biome",
		version: "~2.5.13"
	},
	"@nedcloarbr/biome-config": {
		name: "@nedcloarbr/biome-config",
		version: "^2.2.0"
	},
	"@eslint/eslintrc": {
		name: "@eslint/eslintrc",
		version: "^3.2.0"
	},
	"@eslint/js": {
		name: "@eslint/js",
		version: "^9.18.0"
	},
	eslint: {
		name: "eslint",
		version: "^9.18.0"
	},
	"eslint-config-prettier": {
		name: "eslint-config-prettier",
		version: "^10.0.1"
	},
	"eslint-plugin-prettier": {
		name: "eslint-plugin-prettier",
		version: "^5.2.3"
	},
	oxlint: {
		name: "oxlint",
		version: "^1.95.0"
	},
	"oxlint-tsgolint": {
		name: "oxlint-tsgolint",
		version: "^7.0.2009"
	},
	prettier: {
		name: "prettier",
		version: "^3.4.2"
	},
	"typescript-eslint": {
		name: "typescript-eslint",
		version: "^8.20.0"
	},
	"@nestjs/testing": {
		name: "@nestjs/testing",
		version: "^11.0.1"
	},
	jest: {
		name: "jest",
		version: "^29.7.0"
	},
	"@types/jest": {
		name: "@types/jest",
		version: "^29.5.14"
	},
	supertest: {
		name: "supertest",
		version: "^7.0.0"
	},
	"@types/supertest": {
		name: "@types/supertest",
		version: "^6.0.2"
	},
	"ts-jest": {
		name: "ts-jest",
		version: "^29.2.5"
	},
	vitest: {
		name: "vitest",
		version: "^4.1.12"
	},
	vite: {
		name: "vite",
		version: "^8.4.0"
	},
	"unplugin-swc": {
		name: "unplugin-swc",
		version: "^2.0.0"
	},
	"vite-tsconfig-paths": {
		name: "vite-tsconfig-paths",
		version: "^5.1.4"
	},
	"@vitest/ui": {
		name: "@vitest/ui",
		version: "^4.1.12"
	},
	"@vitest/coverage-v8": {
		name: "@vitest/coverage-v8",
		version: "^4.1.12"
	},
	husky: {
		name: "husky",
		version: "^9.1.7"
	},
	"@commitlint/cli": {
		name: "@commitlint/cli",
		version: "^19.8.0"
	},
	"@commitlint/config-conventional": {
		name: "@commitlint/config-conventional",
		version: "^19.8.0"
	},
	"@commitlint/config-angular": {
		name: "@commitlint/config-angular",
		version: "^19.8.0"
	},
	"lint-staged": {
		name: "lint-staged",
		version: "^15.5.1"
	},
	prisma: {
		name: "prisma",
		version: "^7.2.0"
	},
	"@types/pg": {
		name: "@types/pg",
		version: "^8.16.0"
	}
};
