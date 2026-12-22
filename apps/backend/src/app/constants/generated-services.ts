/**
 * Services of the generated projects: the port each one listens on (inside the containers and, by default, on the
 * host) and the variables more than one plugin reads, so the .env, docker-compose.yml and the templates agree
 */
export const SERVICE_PORTS = {
	api: 4404,
	microservice: 3001,
	redis: 6379,
	postgres: 5432,
	mysql: 3306,
	sqlserver: 1433,
	mongodb: 27017,
	rabbitmq: 5672,
	elasticsearch: 9200,
	lavalink: 2333,
	mailpitSmtp: 1025,
	mailpitUi: 8025,
	otlp: 4318,
	/** Not its usual 3000, where frontends run */
	grafana: 3002
} as const;

export const ENV = {
	databaseUrl: "DATABASE_URL",
	redisUrl: "REDIS_URL",
	redisPort: "REDIS_PORT",
	redisPassword: "REDIS_PASSWORD",
	rabbitmqUrl: "RABBITMQ_URL",
	rabbitmqPort: "RABBITMQ_PORT",
	rabbitmqUsername: "RABBITMQ_USERNAME",
	rabbitmqPassword: "RABBITMQ_PASSWORD",
	microservicePort: "MICROSERVICE_PORT",
	mongodbUrl: "MONGODB_URL",
	mongodbPort: "MONGODB_PORT",
	mongodbUsername: "MONGODB_USERNAME",
	mongodbPassword: "MONGODB_PASSWORD",
	elasticsearchUrl: "ELASTICSEARCH_URL",
	elasticsearchPort: "ELASTICSEARCH_PORT",
	elasticsearchPassword: "ELASTICSEARCH_PASSWORD",
	corsOrigin: "CORS_ORIGIN",
	otlpEndpoint: "OTEL_EXPORTER_OTLP_ENDPOINT",
	grafanaPassword: "GRAFANA_PASSWORD"
} as const;
