import { COMPOSE_HARDENING, COMPOSE_LOGGING, type ComposeService } from "../../../core/docker-contributions.js";

/**
 * Hardened PostgreSQL: official image with a pinned version, non-root, read-only filesystem, no Linux
 * capabilities, SCRAM-only authentication, resource limits and a port published on the host only
 */

export const postgresDockerfileTemplate = {
	name: "Dockerfile",
	path: "docker/postgres",
	content: `
ARG POSTGRES_VERSION=17.12
ARG POSTGRES_ALPINE_VERSION=3.24

FROM postgres:\${POSTGRES_VERSION}-alpine\${POSTGRES_ALPINE_VERSION}

COPY postgresql.conf /etc/postgresql/postgresql.conf
COPY databases.sql /docker-entrypoint-initdb.d/databases.sql

ENV POSTGRES_INITDB_ARGS="--auth-host=scram-sha-256 --auth-local=scram-sha-256"

USER postgres

HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=5 \\
  CMD pg_isready -U "\${POSTGRES_USER:-postgres}" -d "\${POSTGRES_DB:-postgres}" || exit 1

CMD ["postgres", "-c", "config_file=/etc/postgresql/postgresql.conf"]
`.trim()
};

export const postgresConfigTemplate = {
	name: "postgresql.conf",
	path: "docker/postgres",
	content: `
listen_addresses = '*'
max_connections = 100
shared_buffers = 256MB

password_encryption = scram-sha-256

log_destination = 'stderr'
log_connections = on
log_disconnections = on
log_min_duration_statement = 1000
log_line_prefix = '%m [%p] %u@%d '

timezone = 'UTC'
`.trim()
};

export const postgresComposeTemplate: ComposeService = {
	name: "postgres",
	volumes: ["postgres-data"],
	definition: `
    build: ./docker/postgres
    restart: unless-stopped
    read_only: true
${COMPOSE_HARDENING}
    ports:
      - "127.0.0.1:\${POSTGRES_PORT:-5432}:5432"
    environment:
      POSTGRES_USER: \${POSTGRES_USERNAME:-postgres}
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD in .env}
      POSTGRES_DB: \${POSTGRES_DATABASE:-mydb}
    volumes:
      - postgres-data:/var/lib/postgresql/data
    tmpfs:
      - /tmp
      - /var/run/postgresql
    shm_size: 256m
    mem_limit: 1g
    pids_limit: 200
${COMPOSE_LOGGING}`
};

/** Databases of the modules other than Prisma, created on the first start of the server */
export function postgresDatabasesTemplate(names: readonly string[]) {
	return {
		name: "databases.sql",
		path: "docker/postgres",
		content: [
			"-- Databases of the modules other than Prisma, created on the first start of the server",
			...names.map((name) => `CREATE DATABASE ${name};`)
		].join("\n")
	};
}
