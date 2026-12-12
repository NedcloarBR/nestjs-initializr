import { randomUUID } from "node:crypto";
import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { Observable } from "rxjs";

@Injectable()
export class RequestIdInterceptor implements NestInterceptor {
	// biome-ignore lint/suspicious/noExplicitAny: <>
	intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
		const request = context.switchToHttp().getRequest<FastifyRequest>();
		const reply = context.switchToHttp().getResponse<FastifyReply>();

		let requestId = request.headers["x-request-id"] as string;

		if (!requestId) {
			requestId = randomUUID();
			reply.header("x-request-id", requestId);
		}

		request.requestId = requestId;

		return next.handle();
	}
}
