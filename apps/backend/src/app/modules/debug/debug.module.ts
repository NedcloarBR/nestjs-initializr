import { Module } from "@nestjs/common";
import { PluginGeneratorModule } from "../generator/generator.module.js";
import { DebugController } from "./debug.controller.js";
import { DebugGateway } from "./debug.gateway.js";
import { DebugService } from "./debug.service.js";

@Module({
	imports: [PluginGeneratorModule],
	controllers: [DebugController],
	providers: [DebugGateway, DebugService],
	exports: [DebugGateway, DebugService]
})
export class DebugModule {}
