import path from "node:path";
import { Global, Module, type Provider } from "@nestjs/common";
import { ConfigModule as NestConfigModule } from "@nestjs/config";
import { Services } from "../../constants/services.js";
import { ConfigService } from "./config.service.js";
import { configValidator } from "./config.validator.js";

const providers: Provider[] = [{ provide: Services.Config, useClass: ConfigService }];

@Global()
@Module({
	imports: [
		NestConfigModule.forRoot({
			isGlobal: false,
			envFilePath: [path.join(process.cwd(), `.env.${process.env.NODE_ENV}`)],
			validate: configValidator
		})
	],
	providers: [...providers]
})
export class ConfigModule {}
