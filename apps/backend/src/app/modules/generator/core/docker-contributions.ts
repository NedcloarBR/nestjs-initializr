/** Another container of docker-compose.yml, which the app waits for */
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
	/** Route (after the global prefix) the healthcheck expects a 2xx from; any answer counts without it */
	healthcheckPath?: string;
	/** Arguments of node, before dist/main */
	nodeArguments?: string[];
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

/** Compose file of the project, and the one that runs the app in development mode on top of it */
export const COMPOSE_FILE = "docker-compose.yml";
export const COMPOSE_DEV_FILE = "docker-compose.dev.yml";
/** Files of every container: docker/<service>, the app's in docker/app */
export const DOCKER_DIR = "docker";

/** The image of the app; the build context stays the root of the project */
export const APP_DOCKER_DIR = `${DOCKER_DIR}/app`;
export const APP_DOCKERFILE = "Dockerfile";
/** BuildKit reads <Dockerfile>.dockerignore next to a Dockerfile outside the root, in place of .dockerignore */
export const APP_DOCKERIGNORE = `${APP_DOCKERFILE}.dockerignore`;

/** Rules every service of the generated projects follows, defined once at the top of docker-compose.yml */
const SERVICE_DEFAULTS = `
x-service: &service
  security_opt:
    - no-new-privileges:true
  cap_drop:
    - ALL
  logging:
    driver: json-file
    options:
      max-size: 10m
      max-file: "3"`.slice(1);

/** Line of a service that applies SERVICE_DEFAULTS */
export const COMPOSE_HARDENING = "    <<: *service";

/** Part of SERVICE_DEFAULTS: kept so the services read as before, it writes nothing */
export const COMPOSE_LOGGING = "";

export function composeFile(services: readonly ComposeService[], projectName?: string): string {
	const volumes = services.flatMap((service) => service.volumes ?? []);
	const body = services.map(
		({ name, definition }) => `  ${name}:\n${definition.replace(/^\n+|\s+$/g, "").replace(/\n\s*\n/g, "\n")}`
	);

	return [
		...(projectName ? [`name: ${projectName}`] : []),
		SERVICE_DEFAULTS,
		`services:\n${body.join("\n\n")}`,
		...(volumes.length > 0 ? [`volumes:\n${volumes.map((volume) => `  ${volume}:`).join("\n")}`] : [])
	].join("\n\n");
}
