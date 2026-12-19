import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { ConfigNamespace } from "../../../core/config-namespaces.js";
import { when } from "../../../core/template-utils.js";

export const OBSERVE_DIR = "src/modules/observe";

export const OBSERVE_EXTENSIONS = ["error-source", "forward-logs"] as const;
export type ObserveExtension = (typeof OBSERVE_EXTENSIONS)[number];

export interface ObserveSettings {
	projectName: string;
	extensions: readonly ObserveExtension[];
	authentication: boolean;
	health: boolean;
	openTelemetry: boolean;
	withConfig: boolean;
}

export const observeConfigNamespace: ConfigNamespace = {
	name: "observe",
	validators: ["IsOptional", "IsString"],
	environment: `
  @IsOptional()
  @IsString()
  public OBSERVE_APP_KEY?: string;

  @IsOptional()
  @IsString()
  public OBSERVE_APP_SECRET?: string;
`,
	config: "appKey: env.OBSERVE_APP_KEY,\n  appSecret: env.OBSERVE_APP_SECRET"
};

const constantsTemplate = ({ projectName, health }: ObserveSettings): GeneratedFile => ({
	name: "observe.constants.ts",
	path: OBSERVE_DIR,
	content: [
		`/** Name of this application in the dashboard */\nexport const OBSERVE_SERVICE_ID = ${JSON.stringify(projectName)};`,
		...when(
			health,
			"/** Probes every few seconds say nothing about the users, and count towards the plan */\nexport const IGNORED_ROUTES = [/\\/health(?:\\/|\\?|$)/];"
		)
	].join("\n\n")
});

function moduleTemplate({
	extensions,
	authentication,
	health,
	openTelemetry,
	withConfig
}: ObserveSettings): GeneratedFile {
	const http = [
		...when(health, "ignore: IGNORED_ROUTES"),
		...when(
			authentication,
			`// Opaque id, never a name or an email\n          getUserId: (request: { user?: { id: string } | null }) => request.user?.id ?? "anonymous"`
		)
	];
	const options = [
		"// Silent until the project has its keys; in production missing keys are worth the warning it logs",
		'enabled: process.env.NODE_ENV === "production" || Boolean(appKey && appSecret),',
		"appKey,",
		"appSecret,",
		...when(openTelemetry, "// The same trace id in both dashboards", "openTelemetry: Boolean(appKey && appSecret),"),
		`serviceId: OBSERVE_SERVICE_ID${http.length > 0 || extensions.includes("forward-logs") ? "," : ""}`,
		...when(
			extensions.includes("forward-logs"),
			"// Tokens, passwords and card numbers are masked before they leave; name your own secrets in redaction.keys",
			`forwardLogs: true${http.length > 0 ? "," : ""}`
		),
		...when(http.length > 0, `http: {\n          ${http.join(",\n          ")}\n        }`)
	].join("\n        ");
	const factory = withConfig
		? `inject: [observeConfig.KEY],
      useFactory: ({ appKey, appSecret }: ObserveConfig) => ({
        ${options}
      })`
		: `useFactory: () => {
        const { OBSERVE_APP_KEY: appKey, OBSERVE_APP_SECRET: appSecret } = process.env;
        return {
        ${options}
        };
      }`;

	return {
		name: "observe.module.ts",
		path: OBSERVE_DIR,
		content: `
import { Module } from "@nestjs/common";
import { createObserveModule } from "@nestjs/observe";
${withConfig ? 'import { type ObserveConfig, observeConfig } from "@/config";\n' : ""}import { ${health ? "IGNORED_ROUTES, " : ""}OBSERVE_SERVICE_ID } from "./observe.constants";

/** A pair bound to the same configuration: main.ts passes ObserveInstrument to NestFactory.create() */
export const { ObserveModule, ObserveInstrument } = createObserveModule({
  ${
		extensions.includes("error-source")
			? "// Sends the lines of your code around each error to the dashboard\n  sourceContext: { linesOfContext: 5 }"
			: "// true also sends the lines of your code around each error to the dashboard\n  sourceContext: false"
	}
});

/**
 * Requests, jobs, queries and errors are recorded without other code. Create the keys with
 * \`npx @nestjs/observe link\` or at observe.nestjs.com
 */
@Module({
  imports: [
    ObserveModule.forRootAsync({
      ${factory}
    })
  ]
})
export class AppObserveModule {}
`.trim()
	};
}

export function observeFiles(settings: ObserveSettings): GeneratedFile[] {
	return [constantsTemplate(settings), moduleTemplate(settings)];
}
