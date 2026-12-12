import { randomBytes } from "node:crypto";

const PLACEHOLDER = /\{\{secret:([\w-]+)\}\}/g;

/** `.env` value for a secret that is random in every project; the same name gives the same value */
export function randomSecret(name: string): string {
	return `{{secret:${name}}}`;
}

/** Fills the secrets in `.env` and leaves them blank in `.env.example`, which is committed */
export function resolveSecrets(content: string): { env: string; example: string } {
	const secrets = new Map<string, string>();

	const env = content.replace(PLACEHOLDER, (_match, name: string) => {
		const secret = secrets.get(name) ?? randomBytes(18).toString("base64url");
		secrets.set(name, secret);
		return secret;
	});
	return { env, example: content.replace(PLACEHOLDER, "") };
}
