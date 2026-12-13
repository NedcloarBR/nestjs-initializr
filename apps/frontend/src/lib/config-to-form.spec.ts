import type { ConfigStructure } from "@/types/config";
import { configToForm } from "./config-to-form";

it("moves saved configs on Node.js releases that left the list to the next LTS", () => {
	const nodeVersionOf = (nodeVersion: string) =>
		configToForm({ packageJson: { name: "app", nodeVersion }, modules: [] } as unknown as ConfigStructure).nodeVersion;

	expect(["20", "21", "22", "23", "24"].map(nodeVersionOf)).toEqual(["20", "22", "22", "24", "24"]);
});
