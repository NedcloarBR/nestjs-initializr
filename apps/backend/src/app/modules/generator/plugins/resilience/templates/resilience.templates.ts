import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { when } from "../../../core/template-utils.js";
import type { UsageNote } from "../../../core/usage-notes.js";

export const RESILIENCE_DIR = "src/modules/resilience";

export const RESILIENCE_EXTENSIONS = ["logger"] as const;
export type ResilienceExtension = (typeof RESILIENCE_EXTENSIONS)[number];

const constantsTemplate: GeneratedFile = {
	name: "resilience.constants.ts",
	path: RESILIENCE_DIR,
	content: `
/** One preset per dependency: its breaker is shared by every route and policy that uses the preset */
export enum ResiliencePreset {
  EXTERNAL_API = "external-api"
}
`.trim()
};

const optionsTemplate: GeneratedFile = {
	name: "resilience.options.ts",
	path: RESILIENCE_DIR,
	content: `
import type { ResilienceModuleOptions } from "@nestjs/resilience";
import { ResiliencePreset } from "./resilience.constants";

/**
 * Defaults fill in the stages a decorator or preset turns on, and never turn one on themselves. Time per attempt
 * times the attempts, plus backoff, must fit inside the client's own timeout
 */
export const RESILIENCE_OPTIONS: ResilienceModuleOptions = {
  defaults: {
    timeout: "5s",
    retry: { attempts: 3, backoff: { delay: "200ms", maxDelay: "2s" } }
  },
  presets: {
    [ResiliencePreset.EXTERNAL_API]: {
      timeout: "2s",
      retry: { attempts: 2 },
      circuitBreaker: { failureRateThreshold: 50, minimumCalls: 10, openDuration: "30s" }
    }
  }
};
`.trim()
};

const loggerTemplate: GeneratedFile = {
	name: "resilience.logger.ts",
	path: RESILIENCE_DIR,
	content: `
import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { ResilienceEvents } from "@nestjs/resilience";

/** Breaker transitions and rejections are what someone should be alerted on */
@Injectable()
export class ResilienceLogger implements OnModuleInit {
  private readonly logger = new Logger("Resilience");

  public constructor(private readonly resilienceEvents: ResilienceEvents) {}

  public onModuleInit(): void {
    this.resilienceEvents.events$.subscribe((event) => {
      switch (event.type) {
        case "circuit-open":
        case "circuit-half-open":
        case "circuit-closed":
          this.logger.warn(\`Circuit "\${event.policy}" went from \${event.from} to \${event.to}\`);
          break;
        case "bulkhead-rejected":
          this.logger.warn(\`\${event.source} is at capacity (\${event.active} running, \${event.queued} queued)\`);
          break;
        case "fallback":
          this.logger.log(\`\${event.source} answered with its fallback\`);
          break;
      }
    });
  }
}
`.trim()
};

function moduleTemplate(logger: boolean): GeneratedFile {
	return {
		name: "resilience.module.ts",
		path: RESILIENCE_DIR,
		content: `
import { Module } from "@nestjs/common";
import { ResilienceModule } from "@nestjs/resilience";
${logger ? 'import { ResilienceLogger } from "./resilience.logger";\n' : ""}import { RESILIENCE_OPTIONS } from "./resilience.options";

/** Global: one interceptor applies @Retry(), @Timeout(), @CircuitBreaker(), @Bulkhead() and @Fallback() everywhere */
@Module({
  imports: [ResilienceModule.forRoot(RESILIENCE_OPTIONS)]${logger ? ",\n  providers: [ResilienceLogger]" : ""}
})
export class AppResilienceModule {}
`.trim()
	};
}

export function resilienceFiles(logger: boolean): GeneratedFile[] {
	return [constantsTemplate, optionsTemplate, ...when(logger, loggerTemplate), moduleTemplate(logger)];
}

export const RESILIENCE_USAGE: UsageNote = {
	title: "Resilience",
	text: "Decorate the routes that depend on another service: retries, timeout and circuit breaker come from a preset. They are in `src/modules/resilience/resilience.options.ts`: use one for each service, so they do not share a circuit breaker.",
	code: `
import { Controller, Get } from "@nestjs/common";
import { Resilience, Signal } from "@nestjs/resilience";
import { ResiliencePreset } from "@/modules/resilience/resilience.constants";

@Controller("weather")
export class WeatherController {
  @Get()
  @Resilience(ResiliencePreset.EXTERNAL_API)
  public async today(@Signal() signal: AbortSignal): Promise<unknown> {
    const response = await fetch("https://api.example.com/today", { signal });
    return response.json();
  }
}`
};
