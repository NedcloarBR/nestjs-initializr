import type { NestVersion } from "../nest-versions.js";
import type { DEV_NPM_DEPENDENCIES, NPM_DEPENDENCIES } from "./npm-packages.js";

type PackageKey = keyof typeof NPM_DEPENDENCIES | keyof typeof DEV_NPM_DEPENDENCIES;

/**
 * Versions that differ from the baseline catalog (NestJS 11) for each NestJS major.
 * Packages not listed here keep the baseline version.
 */
export const NEST_VERSION_OVERRIDES: Record<NestVersion, Partial<Record<PackageKey, string>>> = {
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
		necord: "^7.1.1",
		"@necord/localization": "^5.0.0",
		"@necord/pagination": "^3.0.0",
		"@necord/lavalink": "^2.0.0",
		nestwhats: "^4.0.2",
		"@nedcloarbr/nestjs-toolkit": "^2.3.0",
		typescript: "^6.0.3",
		"typescript-eslint": "^8.74.0",
		jest: "^30.5.2",
		"@types/jest": "^30.0.0",
		"ts-jest": "^29.4.15",
		"ts-loader": "^9.6.2",
		"@swc/cli": "^0.8.2",
		"@swc/core": "^1.16.22"
	}
};
