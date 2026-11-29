import type { DynamicTemplate, StaticTemplate } from "../../../../../../types/index.js";
import { PLATFORM_ADAPTERS } from "../../../../../constants/platforms.js";

/** Line of the generated main.ts after which extras register their middleware/pipes */
export const MAIN_PORT_LINE = "const port = 4404;";

export const mainTemplate: DynamicTemplate = (mainType): StaticTemplate => {
	const { adapter, application } = PLATFORM_ADAPTERS[mainType];

	return {
		name: "main.ts",
		path: "src",
		content: `
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { ${adapter}, type ${application} } from "@nestjs/platform-${mainType}";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create<${application}>(AppModule, new ${adapter}());
  const globalPrefix = "api";
  app.setGlobalPrefix(globalPrefix);
  ${MAIN_PORT_LINE}

  await app.listen(port, "0.0.0.0");
  Logger.log(\`Application is running on: http://localhost:\${port}/\${globalPrefix}\`, "Bootstrap");
}

void bootstrap();
`.trim()
	};
};
