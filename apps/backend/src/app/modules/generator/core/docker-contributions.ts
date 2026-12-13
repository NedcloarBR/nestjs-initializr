/** Another container of docker-compose.yml, which the API waits for */
export interface ComposeService {
	name: string;
	/** Body of the service, indented by 4 spaces */
	definition: string;
	/** Named volumes the definition mounts */
	volumes?: string[];
}

/** What a plugin needs from the containers of the project (see BasePlugin.addDocker) */
export interface DockerContribution {
	/** Files and folders the install scripts read, besides the manifests */
	installFiles?: string[];
	/** Variables set only while installing */
	installEnvironment?: string;
	/** Files and folders the running app reads, besides dist and node_modules */
	runtimeFiles?: string[];
	/** Debian packages of the final image */
	runtimePackages?: string[];
	/** Commands run as root in the final image, after the packages are installed */
	runtimeSetup?: string[];
	/** Variables of the final image */
	runtimeEnvironment?: string[];
	/** Replaces `node dist/main`, in shell form */
	command?: string;
	/** Variables docker-compose.yml overrides in .env */
	environment?: string[];
	ports?: string[];
	/** Folders the app writes to. Each gets a volume: the rest of the container is read-only */
	dataFolders?: string[];
	/** Memory limit, when the default is not enough */
	memory?: string;
	/** Process and thread limit, when the default is not enough */
	pids?: number;
	service?: ComposeService;
}

export const DOCKER_CONTRIBUTIONS_STATE = "docker:contributions";

/** Rules every service of the generated projects follows */
export const COMPOSE_HARDENING = `
    security_opt:
      - no-new-privileges:true
    cap_drop:
      - ALL`.slice(1);

export const COMPOSE_LOGGING = `
    logging:
      driver: json-file
      options:
        max-size: 10m
        max-file: "3"`.slice(1);

export function composeFile(services: readonly ComposeService[]): string {
	const volumes = services.flatMap((service) => service.volumes ?? []);
	const body = services.map(({ name, definition }) => `  ${name}:\n${definition.replace(/^\n+|\s+$/g, "")}`);

	return [
		`services:\n${body.join("\n\n")}`,
		...(volumes.length > 0 ? [`volumes:\n${volumes.map((volume) => `  ${volume}:`).join("\n")}`] : [])
	].join("\n\n");
}
