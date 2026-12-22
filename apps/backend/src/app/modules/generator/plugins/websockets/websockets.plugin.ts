import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import {
	WEBSOCKET_ADAPTERS,
	WEBSOCKETS_DIR,
	type WebSocketAdapter,
	websocketsFiles,
	wsAdapterStep
} from "./templates/index.js";

/**
 * WebSockets Plugin - gateways with @nestjs/websockets, over Socket.IO or plain WebSockets (ws)
 *
 * The gateway shares the port of the HTTP server
 */
@Plugin({
	name: "websockets",
	displayName: "WebSockets",
	description: "Real-time gateways over Socket.IO or plain WebSockets",
	priority: 400,
	options: { adapter: { values: WEBSOCKET_ADAPTERS, default: "socket.io" } }
})
export class WebSocketsPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("websockets") ?? false;
	}

	protected onGenerate(): void {
		const adapter = this.getOption<WebSocketAdapter>("adapter");
		this.addPkg("@nestjs/websockets");
		if (adapter === "ws") {
			this.addPkg("@nestjs/platform-ws");
			this.addBootstrapStep(wsAdapterStep(this.mainType));
		} else {
			this.addPkg("@nestjs/platform-socket.io");
			// pnpm only resolves direct dependencies, and the gateway imports the Socket type
			this.addPkg("socket.io");
		}

		for (const file of websocketsFiles(adapter)) this.createFile(file.name, file.path, file.content);
		this.setConstants({ import: "WebSocketsModule", from: `${WEBSOCKETS_DIR}/websockets.module` });
	}
}
