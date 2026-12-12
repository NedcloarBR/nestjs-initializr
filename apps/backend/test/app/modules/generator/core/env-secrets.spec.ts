import { RANDOM_SECRET, resolveSecrets } from "../../../../../src/app/modules/generator/core/env-secrets.js";

describe("resolveSecrets()", () => {
	it("gives each secret its own value in .env and none in .env.example", () => {
		const { env, example } = resolveSecrets(`PORT=1\nA=${RANDOM_SECRET}\nB=${RANDOM_SECRET}`);
		const [, a, b] = env.split("\n").map((line) => line.split("=")[1]);

		expect(a).toMatch(/^[\w-]{24}$/);
		expect(a).not.toBe(b);
		expect(example).toBe("PORT=1\nA=\nB=");
	});
});
