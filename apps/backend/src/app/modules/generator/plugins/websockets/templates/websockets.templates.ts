import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { type MainType, PLATFORM_ADAPTERS } from "../../../../../constants/platforms.js";
import { BOOTSTRAP_ORDER, type BootstrapStep } from "../../../core/bootstrap-steps.js";

export const WEBSOCKET_ADAPTERS = ["socket.io", "ws"] as const;
export type WebSocketAdapter = (typeof WEBSOCKET_ADAPTERS)[number];

export const WEBSOCKETS_DIR = "src/modules/websockets";

/** Plain WebSockets need their adapter; Socket.IO is the default of @nestjs/websockets */
export function wsAdapterStep(mainType: MainType): BootstrapStep {
	const { application } = PLATFORM_ADAPTERS[mainType];
	return {
		order: BOOTSTRAP_ORDER.websockets,
		file: {
			name: "websockets.ts",
			exports: ["setupWebSockets"],
			content: `
import type { ${application} } from "@nestjs/platform-${mainType}";
import { WsAdapter } from "@nestjs/platform-ws";

export function setupWebSockets(app: ${application}): void {
  app.useWebSocketAdapter(new WsAdapter(app));
}
`.trim()
		},
		call: "setupWebSockets(app);"
	};
}

function constantsTemplate(adapter: WebSocketAdapter): GeneratedFile {
	return {
		name: "websockets.constants.ts",
		path: WEBSOCKETS_DIR,
		content: `
/** Events the clients send and receive */
export enum GatewayEvent {
  PING = "ping",
  PONG = "pong"
}
${
	adapter === "ws"
		? `
/** Path of the WebSocket endpoint, on the port of the HTTP server */
export const WS_PATH = "/ws";
`
		: ""
}`.trim()
	};
}

const gatewayDecorator: Record<WebSocketAdapter, string> = {
	ws: '/** Plain WebSockets: messages are JSON such as { "event": "ping", "data": "hi" } */\n@WebSocketGateway({ path: WS_PATH })',
	"socket.io":
		"/** Socket.IO on /socket.io; set cors to the origins of your front-end */\n@WebSocketGateway({ cors: { origin: process.env.CORS_ORIGIN } })"
};

const connectionHandler: Record<WebSocketAdapter, string> = {
	ws: 'public handleConnection(): void {\n    this.logger.log("Client connected");',
	// biome-ignore lint/suspicious/noTemplateCurlyInString: template literal of the generated code
	"socket.io": "public handleConnection(client: Socket): void {\n    this.logger.log(`Client ${client.id} connected`);"
};

function gatewayTemplate(adapter: WebSocketAdapter): GeneratedFile {
	return {
		name: "events.gateway.ts",
		path: WEBSOCKETS_DIR,
		content: `
import { Logger } from "@nestjs/common";
import {
  MessageBody,
  type OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  type WsResponse
} from "@nestjs/websockets";
${adapter === "ws" ? "" : 'import type { Socket } from "socket.io";\n'}import { GatewayEvent${adapter === "ws" ? ", WS_PATH" : ""} } from "./websockets.constants";

${gatewayDecorator[adapter]}
export class EventsGateway implements OnGatewayConnection {
  private readonly logger = new Logger(EventsGateway.name);

  ${connectionHandler[adapter]}
  }

  @SubscribeMessage(GatewayEvent.PING)
  public ping(@MessageBody() data: unknown): WsResponse<unknown> {
    return { event: GatewayEvent.PONG, data };
  }
}
`.trim()
	};
}

const moduleTemplate: GeneratedFile = {
	name: "websockets.module.ts",
	path: WEBSOCKETS_DIR,
	content: `
import { Module } from "@nestjs/common";
import { EventsGateway } from "./events.gateway";

@Module({ providers: [EventsGateway] })
export class WebSocketsModule {}
`.trim()
};

export function websocketsFiles(adapter: WebSocketAdapter): GeneratedFile[] {
	return [constantsTemplate(adapter), gatewayTemplate(adapter), moduleTemplate];
}
