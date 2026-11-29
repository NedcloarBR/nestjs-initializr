import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { IoAdapter } from "@nestjs/platform-socket.io";
import { instrument } from "@socket.io/admin-ui";
import type { Server, ServerOptions } from "socket.io";
import { Services } from "../../constants/services.js";
// biome-ignore lint/style/useImportType: Cannot use 'import type' in Dependency Injection
import { ConfigService } from "../../modules/config/index.js";

export class SocketInstrumentAdapter extends IoAdapter {
	private readonly configService: ConfigService;

	public constructor(app: NestFastifyApplication) {
		super(app);
		this.configService = app.get<ConfigService>(Services.Config);
	}

	public createIOServer(port: number | undefined, options?: ServerOptions): Server {
		const server = super.createIOServer(port, {
			...options,
			cors: {
				origin: "*",
				methods: ["GET", "POST"],
				credentials: false
			}
		});

		const enabled = this.configService.get("SOCKET_ADMIN_ENABLED");
		if (!enabled) {
			return server;
		}

		instrument(server, {
			auth: {
				type: "basic",
				username: this.configService.get("SOCKET_ADMIN_USERNAME"),
				password: this.configService.get("SOCKET_ADMIN_PASSWORD")
			}
		});

		return server;
	}
}
