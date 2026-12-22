import type { Script } from "../../../../../common/index.js";
import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { DevNpmPackageKey } from "../../../../../constants/packages/index.js";
import { type MainType, PLATFORM_ADAPTERS } from "../../../../../constants/platforms.js";
import { APP_MODULE_DIR } from "../../../core/project-layout.js";
export const JestConfigTemplate = `import type { Config } from 'jest';

const scope = process.env.TEST_SCOPE ?? 'unit';

const testRegexMap: Record<string, string> = {
  unit: '.*\\\\.spec\\\\.ts$',
  integration: '.*\\\\.int-spec\\\\.ts$',
  e2e: '.*\\\\.e2e-spec\\\\.ts$',
};

// Jest require()s ESM-only packages from Node.js 24.9 on; before it, path-to-regexp 9 (of @fastify/middie) is compiled
const [major, minor] = process.versions.node.split('.').map(Number);
const loadsEsmNatively = major > 24 || (major === 24 && minor >= 9);

const config: Config = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  // Mirrors the paths of tsconfig.json, which Node.js cannot import from here without an import attribute
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  testRegex: testRegexMap[scope],
  transform: {
    // 151002: "hybrid module kind" warning emitted for module: nodenext (NestJS 12 tsconfig)
    '^.+\\\\.ts$': ['ts-jest', { diagnostics: { ignoreCodes: [151002] } }],
    ...(loadsEsmNatively ? {} : { '^.+\\\\.js$': ['ts-jest', { tsconfig: { allowJs: true }, diagnostics: false }] }),
  },
  ...(loadsEsmNatively ? {} : { transformIgnorePatterns: ['^(?!.*/node_modules/path-to-regexp/).*/node_modules/'] }),
  collectCoverageFrom: ['**/*.(t|j)s'],
  coverageDirectory: '../coverage',
  testEnvironment: 'node'
};

export default config;
`;

/**
 * Jest only loads ESM-only packages from CommonJS tests with the VM modules of Node.js: those of NestJS 12, and on 11
 * the path-to-regexp of @fastify/middie, which e2e tests on Fastify load
 */
const JEST = "node --experimental-vm-modules node_modules/jest/bin/jest.js";

export function jestScripts(): Script[] {
	const jest = `${JEST} --runInBand --env-file=.env.test`;
	return [
		{ name: "test", command: jest },
		{ name: "test:watch", command: `${jest} --watch` },
		{ name: "test:coverage", command: `${jest} --coverage` },
		{
			name: "test:debug",
			command:
				"node --inspect-brk --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand --env-file=.env.test"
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
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

const scope = process.env.TEST_SCOPE ?? 'unit';

const testFilePatterns: Record<string, string[]> = {
  unit: ['**/*.spec.ts'],
  integration: ['**/*.int-spec.ts'],
  e2e: ['**/*.e2e-spec.ts'],
};

export default defineConfig(({ mode }) => ({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  resolve: { tsconfigPaths: true },
  test: {
    // Every variable of .env and .env.test, as the app reads them when it starts
    env: loadEnv(mode, process.cwd(), ''),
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
}));
`;

export const vitestTemplate: { config: string; packages: DevNpmPackageKey[] } = {
	config: VITEST_CONFIG,
	packages: ["vitest", "vite", "unplugin-swc", "@swc/core", "@vitest/ui", "@vitest/coverage-v8"]
};

export type TestRunner = "jest" | "vitest";

/** The globals come from an import: the tsconfig of the project only has the types of Node.js */
function testImports(runner: TestRunner, names: string[], others: string[]): string {
	const globals = `import { ${names.sort().join(", ")} } from "${runner === "vitest" ? "vitest" : "@jest/globals"}";`;
	return [...others, globals].sort((a, b) => a.split('"')[1].localeCompare(b.split('"')[1])).join("\n");
}

function appControllerSpec(runner: TestRunner): GeneratedFile {
	return {
		name: "app.controller.spec.ts",
		path: APP_MODULE_DIR,
		content: `
${testImports(runner, ["beforeEach", "describe", "expect", "it"], ['import { Test } from "@nestjs/testing";'])}
import { AppController } from "./app.controller";
import { AppService } from "./app.service";

describe("AppController", () => {
  let controller: AppController;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService]
    }).compile();
    controller = moduleRef.get(AppController);
  });

  it("answers the root route", () => {
    expect(controller.getHello()).toBe("Hello World!");
  });
});
`.trim()
	};
}

/** The whole AppModule over HTTP: the services it connects to must be running (docker compose up) */
function appE2eSpec(runner: TestRunner, mainType: MainType): GeneratedFile {
	const { adapter, application } = PLATFORM_ADAPTERS[mainType];
	const platform =
		mainType === "express"
			? `import type { ${application} } from "@nestjs/platform-${mainType}";`
			: `import { ${adapter}, type ${application} } from "@nestjs/platform-${mainType}";`;
	const imports = testImports(
		runner,
		["afterAll", "beforeAll", "describe", "it"],
		['import { Test } from "@nestjs/testing";', platform, 'import request from "supertest";']
	);
	return {
		name: "app.e2e-spec.ts",
		path: "test",
		content: `
${imports}
import { AppModule } from "@/app/app.module";

describe("App (e2e)", () => {
  let app: ${application};

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<${application}>(${mainType === "express" ? "" : `new ${adapter}()`});
    await app.init();${
			mainType === "fastify"
				? `
    // Fastify registers its routes only once it is ready
    await app.getHttpAdapter().getInstance().ready();`
				: ""
		}
  });

  afterAll(async () => {
    await app.close();
  });

  it("answers GET /", () => request(app.getHttpServer()).get("/").expect(200).expect("Hello World!"));
});
`.trim()
	};
}

export const testFiles = (runner: TestRunner, mainType: MainType): GeneratedFile[] => [
	appControllerSpec(runner),
	appE2eSpec(runner, mainType)
];
