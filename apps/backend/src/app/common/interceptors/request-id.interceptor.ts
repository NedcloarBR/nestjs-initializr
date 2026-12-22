import { randomUUID } from "node:crypto";
import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { Observable } from "rxjs";

/** Ids of callers are echoed in logs and responses, so anything else is replaced */
const REQUEST_ID = /^[\w-]{1,64}$/;

@Injectable()
export class RequestIdInterceptor implements NestInterceptor {
	// biome-ignore lint/suspicious/noExplicitAny: <>
	intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
		const request = context.switchToHttp().getRequest<FastifyRequest>();
		const reply = context.switchToHttp().getResponse<FastifyReply>();

		const received = request.headers["x-request-id"];
		if (typeof received === "string" && REQUEST_ID.test(received)) {
			request.requestId = received;
			return next.handle();
		}

		request.requestId = randomUUID();
		reply.header("x-request-id", request.requestId);

		return next.handle();
	}
}
