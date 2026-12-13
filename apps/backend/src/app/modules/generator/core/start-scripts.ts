import type { NodeVersion } from "../../../constants/nest-versions.js";

export const START_SCRIPTS: ReadonlySet<string> = new Set(["start", "start:dev", "start:debug", "start:prod", "repl"]);

interface StartSettings {
	nodeVersion: NodeVersion;
	/** Nothing else in the project reads .env: ConfigModule does */
	loadEnv: boolean;
	/** Arguments of node, such as `--import` */
	nodeArguments: readonly string[];
}

/** Adds what the application needs from node to a script that starts it, through the Nest CLI or directly */
export function startScript(command: string, { nodeVersion, loadEnv, nodeArguments }: StartSettings): string {
	if (command.startsWith("nest start")) {
		const exec = nodeArguments.length > 0 ? ` --exec "node ${nodeArguments.join(" ")}"` : "";
		return `${command}${loadEnv ? " --env-file .env" : ""}${exec}`;
	}
	// Node.js 20 only has the flag that requires the file
	const envFlag = nodeVersion === "20" ? "--env-file=.env" : "--env-file-if-exists=.env";
	return command.replace(/^node /, ["node", ...(loadEnv ? [envFlag] : []), ...nodeArguments, ""].join(" "));
}
