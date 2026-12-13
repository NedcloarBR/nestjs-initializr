import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { ExtraPackagesDTO } from "../../../../../src/app/modules/generator/dtos/extra-packages.dto.js";

const errorsOf = (value: object) =>
	validateSync(plainToInstance(ExtraPackagesDTO, { name: "dayjs", version: "1.0.0", dev: false, ...value }));

describe("ExtraPackagesDTO", () => {
	it.each([{ name: "dayjs" }, { name: "@scope/package" }, { version: "1.0.0-beta.1" }])("accepts %o", (value) => {
		expect(errorsOf(value)).toEqual([]);
	});

	it.each([
		{ name: "../../etc" },
		{ name: "a b" },
		{ name: 'x", "y' },
		{ name: "@scope/../x" },
		{ version: "latest" },
		{ version: '1.0.0-x"y' }
	])("rejects %o", (value) => {
		expect(errorsOf(value)).toHaveLength(1);
	});
});
