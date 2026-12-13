import type { NestVersion, NodeVersion } from "../nest-versions.js";
import type { DEV_NPM_DEPENDENCIES, NPM_DEPENDENCIES } from "./npm-packages.js";

type PackageKey = keyof typeof NPM_DEPENDENCIES | keyof typeof DEV_NPM_DEPENDENCIES;
type VersionOverrides = Partial<Record<PackageKey, string>>;

/**
 * Versions that differ from the baseline catalog (NestJS 11) for each NestJS major.
 * NestJS 12 tracks current releases, capped at the newest version that still runs on every
 * Node.js version NestJS 12 accepts (20.19+, 22.12+, 24).
 */
export const NEST_VERSION_OVERRIDES: Record<NestVersion, VersionOverrides> = {
	"11": {},
	"12": {
		"@nestjs/common": "^12.6.3",
		"@nestjs/core": "^12.6.3",
		"@nestjs/platform-express": "^12.6.3",
		"@nestjs/platform-fastify": "^12.6.3",
		"@nestjs/testing": "^12.6.3",
		"@nestjs/cli": "^12.0.15",
		"@nestjs/schematics": "^12.0.17",
		"@nestjs/config": "^12.1.1",
		"@nestjs/swagger": "^12.1.3",
		"@nestjs/graphql": "^14.2.2",
		"@nestjs/apollo": "^14.2.2",
		"@nestjs/mercurius": "^14.2.2",
		"class-validator": "^0.15.1",
		"@fastify/helmet": "^13.2.0",
		helmet: "^8.3.0",
		compression: "^1.8.2",
		"@fastify/compress": "^9.3.1",
		necord: "^7.1.1",
		"discord.js": "^14.28.1",
		"@necord/localization": "^5.0.0",
		"@necord/pagination": "^3.0.0",
		"@necord/lavalink": "^2.0.0",
		"lavalink-client": "^2.11.2",
		"nestjs-i18n": "^10.8.5",
		"@nedcloarbr/nestjs-toolkit": "^2.3.0",
		dotenv: "^18.0.10",
		"@prisma/client": "^7.10.1",
		"@prisma/adapter-pg": "^7.10.1",
		pg: "^8.23.1",
		typescript: "^6.0.3",
		"ts-loader": "^9.6.2",
		"@swc/cli": "^0.8.2",
		"@swc/core": "^1.16.22",
		"@eslint/eslintrc": "^3.3.7",
		"@eslint/js": "^9.39.5",
		eslint: "^9.39.5",
		"eslint-config-prettier": "^10.1.9",
		"eslint-plugin-prettier": "^5.5.7",
		prettier: "^3.10.1",
		"typescript-eslint": "^8.74.0",
		globals: "^17.14.0",
		jest: "^30.5.2",
		"@types/jest": "^30.0.0",
		"ts-jest": "^29.4.15",
		supertest: "^7.3.2",
		"@types/supertest": "^7.2.1",
		"vite-tsconfig-paths": "^6.1.1",
		husky: "^9.1.7",
		"@commitlint/cli": "^20.5.3",
		"@commitlint/config-angular": "^20.5.3",
		"@commitlint/config-conventional": "^20.5.3",
		"lint-staged": "^16.4.0",
		prisma: "^7.10.1",
		"@types/pg": "^8.23.1"
	}
};

// Vitest 4 does not support odd Node.js majors
const VITEST_3: VersionOverrides = { vitest: "^3.2.2", "@vitest/ui": "^3.2.2", "@vitest/coverage-v8": "^3.2.2" };

/**
 * Overrides by the project's Node.js version, applied after NEST_VERSION_OVERRIDES:
 * `@types/node` follows the runtime, and packages whose newest releases dropped a runtime are capped.
 */
export const NODE_VERSION_OVERRIDES: Record<NodeVersion, VersionOverrides> = {
	// nestjs-i18n 10.7+ and @scalar/nestjs-api-reference 1.1+ require Node.js 22
	"20": { "@types/node": "^20.19.0", "nestjs-i18n": "~10.6.0", "@scalar/nestjs-api-reference": "~1.0.2" },
	// @types/node is only published for even Node.js majors, so odd ones get the previous LTS types
	"21": { ...VITEST_3, "@types/node": "^20.19.0", "nestjs-i18n": "~10.6.0", "@scalar/nestjs-api-reference": "~1.0.2" },
	"22": { "@types/node": "^22.12.0" },
	"23": { ...VITEST_3, "@types/node": "^22.12.0" },
	"24": { "@types/node": "^24.0.0" }
};

const ESLINT_10 = "ESLint 10 needs Node.js 22.13, and NestJS 12 accepts 22.12";
const APOLLO_5 = "@nestjs/apollo 14 accepts only Apollo Server 5";
const DROPS_NODE_20 = "the next major drops Node.js 20, which NestJS 12 still supports";

/**
 * Packages the newest NestJS major keeps below their latest release on purpose, with the reason.
 * The generator packages report lists them apart from the updates to act on; remove an entry once its reason is gone.
 */
export const VERSION_CAPS: Partial<Record<PackageKey, string>> = {
	"@biomejs/biome": "@nedcloarbr/biome-config 2.2 targets Biome 2.5",
	typescript: "TypeScript 7 (native port) does not ship the JavaScript compiler API @nestjs/cli builds with",
	vitest: DROPS_NODE_20,
	"@vitest/ui": DROPS_NODE_20,
	"@vitest/coverage-v8": DROPS_NODE_20,
	"@commitlint/cli": DROPS_NODE_20,
	"@commitlint/config-angular": DROPS_NODE_20,
	"@commitlint/config-conventional": DROPS_NODE_20,
	"lint-staged": DROPS_NODE_20,
	graphql: DROPS_NODE_20,
	eslint: ESLINT_10,
	"@eslint/js": ESLINT_10,
	"@fastify/static": "@nestjs/swagger accepts up to version 10",
	"@apollo/server": APOLLO_5,
	"@as-integrations/express5": APOLLO_5,
	helmet: DROPS_NODE_20,
	fastify: "@nestjs/platform-fastify depends on this exact version"
};
