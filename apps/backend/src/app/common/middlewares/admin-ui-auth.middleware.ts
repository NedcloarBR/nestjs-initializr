import type { IncomingMessage, ServerResponse } from "node:http";
import { Inject, Injectable, type NestMiddleware } from "@nestjs/common";
import { Services } from "../../constants/services.js";
// biome-ignore lint/style/useImportType: Cannot use 'import type' in Dependency Injection
import { ConfigService } from "../../modules/config/index.js";

@Injectable()
export class AdminUiEnabledMiddleware implements NestMiddleware {
	public constructor(@Inject(Services.Config) private readonly configService: ConfigService) {}

	/** With the Fastify adapter, Nest middlewares receive the raw Node request/response */
	public use(_req: IncomingMessage, res: ServerResponse, next: () => void): void {
		if (!this.configService.get("SOCKET_ADMIN_ENABLED")) {
			res.statusCode = 404;
			res.end();
			return;
		}

		next();
	}
}
