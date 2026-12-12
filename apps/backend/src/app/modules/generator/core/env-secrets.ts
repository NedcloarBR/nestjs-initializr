import { randomBytes } from "node:crypto";

/** Value plugins write in `.env` for secrets that need a different random value in every project */
export const RANDOM_SECRET = "{{random-secret}}";

/** Fills the secrets in `.env` and leaves them blank in `.env.example`, which is committed */
export function resolveSecrets(content: string): { env: string; example: string } {
	return {
		env: content.replaceAll(RANDOM_SECRET, () => randomBytes(18).toString("base64url")),
		example: content.replaceAll(RANDOM_SECRET, "")
	};
}
