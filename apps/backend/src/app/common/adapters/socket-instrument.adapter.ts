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
		// Nest passes partial gateway options here; IoAdapter fills in the socket.io defaults
		const server = super.createIOServer(port, {
			...options,
			cors: {
				origin: "*",
				methods: ["GET", "POST"],
				credentials: false
			}
		} as ServerOptions);

		const enabled = this.configService.get("SOCKET_ADMIN_ENABLED");
		// ConfigDTO requires both credentials when the admin UI is enabled (@ValidateIf)
		const username = this.configService.get("SOCKET_ADMIN_USERNAME");
		const password = this.configService.get("SOCKET_ADMIN_PASSWORD");
		if (!(enabled && username && password)) {
			return server;
		}

		instrument(server, {
			auth: { type: "basic", username, password }
		});

		return server;
	}
}
