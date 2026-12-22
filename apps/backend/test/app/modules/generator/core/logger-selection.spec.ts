import { normalizeLogger } from "../../../../../src/app/modules/generator/core/logger-selection.js";
import type { MetadataDTO } from "../../../../../src/app/modules/generator/dtos/metadata.dto.js";

const normalize = (metadata: object) => normalizeLogger(metadata as MetadataDTO);

describe("normalizeLogger", () => {
	it("turns the pino module of saved configurations into the logger", () => {
		expect(normalize({ modules: ["pino", "config"] })).toEqual({ modules: ["config"], logger: "pino" });
	});

	it("keeps the logger chosen next to the old module", () => {
		expect(normalize({ modules: ["pino"], logger: "winston" })).toEqual({ modules: [], logger: "winston" });
	});

	it("leaves the other projects as they are", () => {
		const metadata = { modules: ["config"] };
		expect(normalize(metadata)).toBe(metadata);
	});
});
