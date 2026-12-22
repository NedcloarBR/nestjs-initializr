import { startScript } from "../../../../../src/app/modules/generator/core/start-scripts.js";

describe("startScript", () => {
	const settings = { nodeVersion: "24", loadEnv: true, nodeArguments: [] } as const;

	it("loads .env through the Nest CLI and node", () => {
		expect(startScript("nest start --watch", settings)).toBe("nest start --watch --env-file .env");
		expect(startScript("node dist/main.js", settings)).toBe("node --env-file-if-exists=.env dist/main.js");
	});

	it("uses the only flag Node.js 20 has", () => {
		expect(startScript("node dist/main", { ...settings, nodeVersion: "20" })).toBe("node --env-file=.env dist/main");
	});

	it("passes the arguments of node and leaves the rest alone", () => {
		const nodeArguments = ["--import", "./dist/instrumentation/index.js"];
		expect(startScript("nest start", { ...settings, loadEnv: false, nodeArguments })).toBe(
			'nest start --exec "node --import ./dist/instrumentation/index.js"'
		);
		expect(startScript("node dist/main.js", { ...settings, loadEnv: false })).toBe("node dist/main.js");
	});
});
