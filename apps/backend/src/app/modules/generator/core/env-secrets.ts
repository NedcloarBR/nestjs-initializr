import { randomBytes } from "node:crypto";

const PLACEHOLDER = /\{\{secret:[\w-]+\}\}/g;

/** `.env` value for a secret that is random in every project; the same name gives the same value */
export function randomSecret(name: string): string {
	return `{{secret:${name}}}`;
}

/** SQL Server only accepts passwords that mix character types */
const MIXED_CHARACTERS = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/;

function generateSecret(): string {
	let secret: string;
	do secret = randomBytes(18).toString("base64url");
	while (!MIXED_CHARACTERS.test(secret));
	return secret;
}

/** Fills the secrets in `.env` and leaves them blank in `.env.example`, which is committed */
export function resolveSecrets(content: string): { env: string; example: string } {
	const secrets = new Map<string, string>();

	const env = content.replace(PLACEHOLDER, (placeholder) => {
		const secret = secrets.get(placeholder) ?? generateSecret();
		secrets.set(placeholder, secret);
		return secret;
	});
	return { env, example: content.replace(PLACEHOLDER, "") };
}
