import type { DynamicTemplate, StaticTemplate } from "../../../../../../types/index.js";
import { PLATFORM_ADAPTERS } from "../../../../../constants/platforms.js";

/** Line of the config-aware main.ts after which extras register their middleware/pipes */
export const CONFIG_MAIN_PORT_LINE = "const port = config.port;";
export const CONFIG_MAIN_PREFIX_LINE = "const globalPrefix = config.prefix;";

/**
 * main.ts of projects with the config module
 */
export const configMainTemplate: DynamicTemplate = (mainType): StaticTemplate => {
	const { adapter, application: platformType } = PLATFORM_ADAPTERS[mainType];

	return {
		name: "main.ts",
		path: "src",
		content: `
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { ${adapter}, type ${platformType} } from "@nestjs/platform-${mainType}";
import { AppModule } from "./app.module";
import { type AppConfig, appConfig } from "./config";

async function bootstrap() {
  const app = await NestFactory.create<${platformType}>(AppModule, new ${adapter}());
  const config = app.get<AppConfig>(appConfig.KEY);
  ${CONFIG_MAIN_PREFIX_LINE}
  app.setGlobalPrefix(globalPrefix);
  ${CONFIG_MAIN_PORT_LINE}

  await app.listen(port, "0.0.0.0");
  Logger.log(\`Application is running on: http://localhost:\${port}/\${globalPrefix}\`, "Bootstrap");
}

void bootstrap();
`.trim()
	};
};
