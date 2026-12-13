import { COMPOSE_HARDENING, COMPOSE_LOGGING, type ComposeService } from "../../../core/docker-contributions.js";

/**
 * The official image already runs as a non-root user, but the kernel only starts its binary when
 * NET_BIND_SERVICE, which the file asks for, is allowed. "prisma migrate" and "prisma db push" create the database.
 * It only writes to its volume and /tmp, so the rest stays read-only like the other databases.
 */
export const sqlServerComposeTemplate: ComposeService = {
	name: "sqlserver",
	volumes: ["sqlserver-data"],
	definition: `
    image: mcr.microsoft.com/mssql/server:2025-CU11-GDR1-ubuntu-24.04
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
    volumes:
      - sqlserver-data:/var/opt/mssql
    tmpfs:
      - /tmp
    healthcheck:
      test: ["CMD-SHELL", "/opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa -P \\"$$MSSQL_SA_PASSWORD\\" -Q 'SELECT 1'"]
      interval: 10s
      timeout: 5s
      start_period: 60s
      retries: 5
    mem_limit: 3g
    pids_limit: 300
${COMPOSE_LOGGING}`
};
