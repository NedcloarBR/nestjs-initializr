import { randomSecret, resolveSecrets } from "../../../../../src/app/modules/generator/core/env-secrets.js";

describe("resolveSecrets()", () => {
	it("repeats the value of the same secret and leaves .env.example blank", () => {
		const { env, example } = resolveSecrets(
			`A=${randomSecret("a")}\nB=${randomSecret("b")}\nURL=x:${randomSecret("a")}@y`
		);
		const [a, b, url] = env.split("\n").map((line) => line.split("=")[1]);

		expect(a).toMatch(/^[\w-]{24}$/);
		expect(b).not.toBe(a);
		expect(url).toBe(`x:${a}@y`);
		expect(example).toBe("A=\nB=\nURL=x:@y");
	});

	it("gives each project its own value", () => {
		expect(resolveSecrets(randomSecret("a")).env).not.toBe(resolveSecrets(randomSecret("a")).env);
	});
});
