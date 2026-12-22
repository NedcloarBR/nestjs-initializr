import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import {
	COMPOSE_HARDENING,
	COMPOSE_LOGGING,
	type ComposeService,
	DOCKER_DIR
} from "../../../core/docker-contributions.js";

const SQLSERVER_IMAGE = "mcr.microsoft.com/mssql/server:2025-CU11-GDR1-ubuntu-24.04";
const DIR = `${DOCKER_DIR}/sqlserver`;
/** Written by start.sh once the databases exist: until then the API must not start */
const READY_FILE = "/tmp/databases-ready";

/**
 * The image has no folder of init scripts like the PostgreSQL and MySQL ones, so start.sh plays that part. The launcher
 * of the image (its ENTRYPOINT) still checks the permissions and passes the stop signal on
 */
export const sqlServerDockerfileTemplate: GeneratedFile = {
	name: "Dockerfile",
	path: DIR,
	content: `
# syntax=docker/dockerfile:1
FROM ${SQLSERVER_IMAGE}

COPY --chmod=755 start.sh /opt/mssql/bin/start.sh

CMD ["/opt/mssql/bin/start.sh"]
`.trim()
};

export const sqlServerStartTemplate: GeneratedFile = {
	name: "start.sh",
	path: DIR,
	content: `
#!/bin/bash
# Starts SQL Server, creates the databases of SQLSERVER_DATABASES that do not exist yet, then waits on the server.
# Prisma creates its own with "prisma migrate"; the other modules need theirs before the API starts
set -euo pipefail

/opt/mssql/bin/sqlservr &
server=$!
trap 'kill -TERM "$server"; wait "$server"' TERM INT

sqlcmd() {
  /opt/mssql-tools18/bin/sqlcmd -C -b -S localhost -U sa -P "$MSSQL_SA_PASSWORD" "$@"
}

until sqlcmd -Q "SELECT 1" > /dev/null 2>&1; do
  kill -0 "$server" 2> /dev/null || exit 1
  sleep 2
done

for database in $(echo "\${MSSQL_EXTRA_DATABASES:-}" | tr , " "); do
  sqlcmd -Q "IF DB_ID('$database') IS NULL CREATE DATABASE [$database]"
done
touch ${READY_FILE}

wait "$server"
`
		.trim()
		.concat("\n")
};

/**
 * The official image already runs as a non-root user, but the kernel only starts its binary when
 * NET_BIND_SERVICE, which the file asks for, is allowed. docker/sqlserver/start.sh creates the databases of the other
 * modules (SQLSERVER_DATABASES); it only writes to its volume and /tmp, so the rest stays read-only like the other databases.
 */
export const sqlServerComposeTemplate: ComposeService = {
	name: "sqlserver",
	volumes: ["sqlserver-data"],
	definition: `
    build: ./${DIR}
    restart: unless-stopped
    read_only: true
${COMPOSE_HARDENING}
    cap_add:
      - NET_BIND_SERVICE
    ports:
      - "127.0.0.1:\${SQLSERVER_PORT:-1433}:1433"
    environment:
      ACCEPT_EULA: "Y"
      MSSQL_PID: Developer
      MSSQL_SA_PASSWORD: \${SQLSERVER_PASSWORD:?set SQLSERVER_PASSWORD in .env}
      MSSQL_EXTRA_DATABASES: \${SQLSERVER_DATABASES:-}
    volumes:
      - sqlserver-data:/var/opt/mssql
    tmpfs:
      - /tmp
    healthcheck:
      test: ["CMD-SHELL", "test -f ${READY_FILE} && /opt/mssql-tools18/bin/sqlcmd -C -b -S localhost -U sa -P \\"$$MSSQL_SA_PASSWORD\\" -Q 'SELECT 1'"]
      interval: 10s
      timeout: 5s
      start_period: 60s
      retries: 5
    mem_limit: 3g
    pids_limit: 300
${COMPOSE_LOGGING}`
};
