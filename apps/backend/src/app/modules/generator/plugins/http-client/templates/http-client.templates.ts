import type { UsageNote } from "../../../core/usage-notes.js";

export type HttpClientLibrary = "@nestjs/axios" | "@nestjs/http-client";

/** A single call in AppModule: the client is global, with a timeout on every request */
export const HTTP_CLIENT_MODULES: Record<HttpClientLibrary, { import: string; importArray: string }> = {
	"@nestjs/http-client": {
		import: "HttpClientModule",
		importArray: 'HttpClientModule.register({ timeout: "10s", isGlobal: true })'
	},
	"@nestjs/axios": { import: "HttpModule", importArray: "HttpModule.register({ timeout: 10_000, global: true })" }
};

const snippets: Record<HttpClientLibrary, string> = {
	"@nestjs/http-client": `
import { HttpClient } from "@nestjs/http-client";
import { Injectable } from "@nestjs/common";

@Injectable()
export class ArticlesClient {
  public constructor(private readonly http: HttpClient) {}

  public async find(id: string): Promise<unknown> {
    const { data } = await this.http.get(\`https://api.example.com/articles/\${id}\`);
    return data;
  }
}`,
	"@nestjs/axios": `
import { HttpService } from "@nestjs/axios";
import { Injectable } from "@nestjs/common";
import { firstValueFrom } from "rxjs";

@Injectable()
export class ArticlesClient {
  public constructor(private readonly http: HttpService) {}

  public async find(id: string): Promise<unknown> {
    const { data } = await firstValueFrom(this.http.get(\`https://api.example.com/articles/\${id}\`));
    return data;
  }
}`
};

export const httpClientUsage = (library: HttpClientLibrary): UsageNote => ({
	title: "HTTP Client",
	text: "Inject the client anywhere; every call has a timeout of 10 seconds.",
	code: snippets[library]
});
