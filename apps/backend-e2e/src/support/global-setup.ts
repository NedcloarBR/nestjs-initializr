/**
 * Start services the app needs to run here (e.g. database, docker-compose).
 * The returned function runs as the global teardown.
 */
// biome-ignore lint/style/noDefaultExport: Vitest loads globalSetup from the default export
export default function setup(): () => void {
	console.log("\nSetting up...\n");

	return () => {
		console.log("\nTearing down...\n");
	};
}
