import { Module } from "@nestjs/common";
import { CacheModule } from "../cache/cache.module.js";
import { HttpModule } from "../http/http.module.js";
import { NpmController } from "./npm.controller.js";
import { NpmService } from "./npm.service.js";

@Module({
	imports: [HttpModule, CacheModule],
	providers: [NpmService],
	controllers: [NpmController]
})
export class NpmModule {}
