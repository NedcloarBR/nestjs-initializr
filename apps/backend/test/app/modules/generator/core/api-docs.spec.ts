import { API_SECURITY_NONE, documentController } from "../../../../../src/app/modules/generator/core/api-docs.js";

describe("documentController", () => {
	const source = `import { Controller, Post } from "@nestjs/common";
import { Service } from "./service";

@Public()
@Controller("a")
@UseGuards(AdminTokenGuard)
export class AController {
  @Post()
  @Idempotent({ required: true })
  public create() {}
}
`;
	const rules = [
		{ on: "@Public(", add: [API_SECURITY_NONE] },
		{ on: "@UseGuards(AdminTokenGuard", add: ['ApiSecurity("admin-token")'] },
		{ on: "@Idempotent(", add: ['ApiHeader({ name: "Idempotency-Key" })'] }
	];

	it("decorates classes and methods, and a key wins over an open route", () => {
		const result = documentController(source, "src/modules/a/a.controller.ts", rules);

		expect(result).toContain('@ApiSecurity("admin-token")');
		expect(result).not.toContain("@ApiSecurity({})");
		expect(result).toMatch(/@ApiHeader\(\{ name: "Idempotency-Key" \}\)\s+public create/);
		expect(result.indexOf("@nestjs/swagger")).toBeLessThan(result.indexOf("./service"));
	});

	it("leaves the file alone when no rule applies", () => {
		const elsewhere = rules.map((rule) => ({ ...rule, within: "src/modules/b" }));
		expect(documentController(source, "src/modules/a/a.controller.ts", elsewhere)).toBe(source);
		expect(documentController(source, "src/modules/a/a.controller.ts", [{ on: "@Get(", add: ["X()"] }])).toBe(source);
	});
});
