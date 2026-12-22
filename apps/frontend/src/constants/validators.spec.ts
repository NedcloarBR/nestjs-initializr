import { configToForm } from "@/lib/config-to-form";
import type { ConfigStructure } from "@/types/config";
import { isValidatorSupported } from "./validators";

describe("validators", () => {
	it("offers the Standard Schema libraries only on NestJS 12", () => {
		expect(isValidatorSupported("zod", "11")).toBe(false);
		expect(isValidatorSupported("zod", "12")).toBe(true);
		expect(isValidatorSupported("class-validator", "11")).toBe(true);
	});

	it("opens configs saved before the choice with class-validator, and keeps the saved one", () => {
		const validatorOf = (validator?: string) =>
			configToForm({
				packageJson: { name: "app", nodeVersion: "24" },
				modules: [],
				validator
			} as unknown as ConfigStructure).validator;

		expect(validatorOf()).toBe("class-validator");
		expect(validatorOf("valibot")).toBe("valibot");
	});
});
