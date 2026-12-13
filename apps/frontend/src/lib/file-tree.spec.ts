import { buildFileTree } from "./file-tree";

describe("buildFileTree", () => {
	it("nests the folders and lists them before the files", () => {
		expect(buildFileTree(["package.json", "src/main.ts", "src/config/index.ts", ".env"])).toEqual([
			{
				name: "src",
				path: "src",
				children: [
					{
						name: "config",
						path: "src/config",
						children: [{ name: "index.ts", path: "src/config/index.ts" }]
					},
					{ name: "main.ts", path: "src/main.ts" }
				]
			},
			{ name: ".env", path: ".env" },
			{ name: "package.json", path: "package.json" }
		]);
	});
});
