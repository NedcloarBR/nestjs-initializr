import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { COMPOSE_HARDENING, COMPOSE_LOGGING, type ComposeService } from "../../../core/docker-contributions.js";

type Flavor = "mysql" | "mariadb";

const flavors = {
	mysql: {
		version: "8.4.13",
		command: "mysqld",
		// During initialization the server does not listen on TCP, so this only passes once it is ready
		healthcheck: "mysqladmin ping -h 127.0.0.1 --silent"
	},
	mariadb: {
		version: "11.8.10",
		command: "mariadbd",
		healthcheck: "healthcheck.sh --connect --innodb_initialized"
	}
} as const;

/** Hardened like the PostgreSQL image: pinned version, non-root, read-only filesystem, no capabilities */
export function mysqlDockerfileTemplate(flavor: Flavor): GeneratedFile {
	const { version, command, healthcheck } = flavors[flavor];
	const versionArg = `${flavor.toUpperCase()}_VERSION`;
	return {
		name: "Dockerfile",
		path: `docker/${flavor}`,
		content: `
ARG ${versionArg}=${version}

FROM ${flavor}:\${${versionArg}}

COPY grants.sh /docker-entrypoint-initdb.d/grants.sh

USER mysql

HEALTHCHECK --interval=10s --timeout=5s --start-period=60s --retries=5 \\
  CMD ${healthcheck} || exit 1

CMD ["${command}", "--skip-name-resolve", "--local-infile=0"]
`.trim()
	};
}

/** Runs once, on the first start of the server; `databases` are those of the modules other than Prisma */
export function mysqlGrantsTemplate(flavor: Flavor, databases: readonly string[] = []): GeneratedFile {
	const user = `'$${flavor.toUpperCase()}_USER'@'%'`;
	const own = databases.flatMap((name) => [
		`CREATE DATABASE IF NOT EXISTS \\\`${name}\\\`;`,
		`GRANT ALL PRIVILEGES ON \\\`${name}\\\`.* TO ${user};`
	]);
	return {
		name: "grants.sh",
		path: `docker/${flavor}`,
		content: `
# "prisma migrate dev" creates temporary databases with this prefix; the others belong to the other modules
docker_process_sql <<SQL
GRANT ALL PRIVILEGES ON \\\`prisma\\_migrate\\_shadow\\_db%\\\`.* TO ${user};
${own.join("\n")}
SQL
`.trim()
	};
}

export function mysqlComposeTemplate(flavor: Flavor): ComposeService {
	const prefix = flavor.toUpperCase();
	return {
		name: flavor,
		volumes: [`${flavor}-data`],
		definition: `
    build: ./docker/${flavor}
    restart: unless-stopped
    read_only: true
${COMPOSE_HARDENING}
    ports:
      - "127.0.0.1:\${${prefix}_PORT:-3306}:3306"
    environment:
      ${prefix}_USER: \${${prefix}_USERNAME:-app}
      ${prefix}_PASSWORD: \${${prefix}_PASSWORD:?set ${prefix}_PASSWORD in .env}
      ${prefix}_ROOT_PASSWORD: \${${prefix}_ROOT_PASSWORD:?set ${prefix}_ROOT_PASSWORD in .env}
      ${prefix}_DATABASE: \${${prefix}_DATABASE:-mydb}
    volumes:
      - ${flavor}-data:/var/lib/mysql
    tmpfs:
      - /tmp
      - /var/run/mysqld
    mem_limit: 1g
    pids_limit: 200
${COMPOSE_LOGGING}`
	};
}
