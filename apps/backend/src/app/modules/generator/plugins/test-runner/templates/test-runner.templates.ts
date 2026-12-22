import type { Script } from "../../../../../common/index.js";
import type { NestVersion, NestVersionVariants } from "../../../../../constants/nest-versions.js";
import type { DevNpmPackageKey } from "../../../../../constants/packages/index.js";
export const JestConfigTemplate = `import type { Config } from 'jest';

const scope = process.env.TEST_SCOPE ?? 'unit';

const testRegexMap: Record<string, string> = {
  unit: '.*\\\\.spec\\\\.ts$',
  integration: '.*\\\\.int-spec\\\\.ts$',
  e2e: '.*\\\\.e2e-spec\\\\.ts$',
};

const config: Config = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  // Mirrors the paths of tsconfig.json, which Node.js cannot import from here without an import attribute
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  testRegex: testRegexMap[scope],
  transform: {
    // 151002: "hybrid module kind" warning emitted for module: nodenext (NestJS 12 tsconfig)
    '^.+\\\\.(t|j)s$': ['ts-jest', { diagnostics: { ignoreCodes: [151002] } }],
  },
  collectCoverageFrom: ['**/*.(t|j)s'],
  coverageDirectory: '../coverage',
  testEnvironment: 'node'
};

export default config;
`;

/** Jest only loads the ESM-only packages of NestJS 12 from CommonJS tests with the VM modules of Node.js */
const JEST_COMMANDS: NestVersionVariants<string> = {
	"11": "jest",
	"12": "node --experimental-vm-modules node_modules/jest/bin/jest.js"
};

export function jestScripts(nestVersion: NestVersion): Script[] {
	const jest = `${JEST_COMMANDS[nestVersion]} --runInBand --env-file=.env.test`;
	const debugFlags = nestVersion === "12" ? "--inspect-brk --experimental-vm-modules" : "--inspect-brk";
	return [
		{ name: "test", command: jest },
		{ name: "test:watch", command: `${jest} --watch` },
		{ name: "test:coverage", command: `${jest} --coverage` },
		{
			name: "test:debug",
			command: `node ${debugFlags} node_modules/jest/bin/jest.js --runInBand --env-file=.env.test`
		},
		{ name: "test:e2e", command: `TEST_SCOPE=e2e ${jest}` },
		{ name: "test:int", command: `TEST_SCOPE=integration ${jest}` }
	];
}

export const vitestScripts = [
	{
		name: "test",
		command: "vitest run"
	},
	{
		name: "test:int",
		command: "TEST_SCOPE=integration vitest run"
	},
	{
		name: "test:e2e",
		command: "TEST_SCOPE=e2e vitest run"
	},
	{
		name: "test:watch",
		command: "vitest watch"
	},
	{
		name: "test:ui",
		command: "vitest --ui"
	}
];

// SWC (instead of Vite's default transform) emits the decorator metadata Nest's dependency injection relies on
const VITEST_CONFIG = `import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

const scope = process.env.TEST_SCOPE ?? 'unit';

const testFilePatterns: Record<string, string[]> = {
  unit: ['**/*.spec.ts'],
  integration: ['**/*.int-spec.ts'],
  e2e: ['**/*.e2e-spec.ts'],
};

export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  resolve: { tsconfigPaths: true },
  test: {
    include: testFilePatterns[scope],
    environment: 'node',
    globals: true,
    ui: false,
    coverage: {
      provider: 'v8',
      reportsDirectory: \`coverage/\${scope}\`,
      reporter: ['text', 'html'],
    },
  },
});
`;

export const vitestTemplate: { config: string; packages: DevNpmPackageKey[] } = {
	config: VITEST_CONFIG,
	packages: ["vitest", "vite", "unplugin-swc", "@swc/core", "@vitest/ui", "@vitest/coverage-v8"]
};
