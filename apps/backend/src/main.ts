import helmet from "@fastify/helmet";
import { Logger, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { AppModule } from "./app/app.module.js";
import { SocketInstrumentAdapter } from "./app/common/adapters/socket-instrument.adapter.js";
import { HttpExceptionFilter } from "./app/common/filters/index.js";
import { AxiosInterceptor, RequestIdInterceptor } from "./app/common/interceptors/index.js";
import { Services } from "./app/constants/services.js";
import type { ConfigService } from "./app/modules/config/index.js";
import { NodeHandler, setupSwagger } from "./lib/index.js";

async function bootstrap() {
	// The frontend server forwards the requests, so without this every visitor would share one rate limit
	const adapter = new FastifyAdapter({ trustProxy: ["loopback", "linklocal", "uniquelocal"] });
	const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter);
	const configService = app.get<ConfigService>(Services.Config);
	const globalPrefix = configService.get("GLOBAL_PREFIX");
	app.setGlobalPrefix(globalPrefix);
	const port = configService.get("PORT");

	app.useGlobalPipes(
		new ValidationPipe({
			always: true,
			whitelist: true,
			forbidNonWhitelisted: true,
			transform: true
		})
	);

	app.useWebSocketAdapter(new SocketInstrumentAdapter(app));

	app.useGlobalFilters(new HttpExceptionFilter(configService));

	app.useGlobalInterceptors(new RequestIdInterceptor(), new AxiosInterceptor());

	app.enableCors({
		origin: configService.get("CORS_ORIGIN"),
		credentials: true,
		methods: ["GET", "POST"],
		allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id"],
		exposedHeaders: ["X-Request-Id"],
		maxAge: 3600
	});

	await app.register(helmet, {
		contentSecurityPolicy: {
			directives: {
				defaultSrc: [`'self'`],
				styleSrc: [`'self'`, `'unsafe-inline'`],
				imgSrc: [`'self'`, "data:", "validator.swagger.io"],
				scriptSrc: [`'self'`, `https: 'unsafe-inline'`]
			}
		}
	});

	app.enableShutdownHooks();

	await setupSwagger(app, globalPrefix, port);

	NodeHandler(app);

	await app.listen(port, "0.0.0.0");
	const appUrl = await app.getUrl();

	Logger.log(`Application is running on: ${appUrl}/${globalPrefix}`, "Bootstrap");
}

void bootstrap();
