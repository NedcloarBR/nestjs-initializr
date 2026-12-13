import type { StaticTemplate } from "../../../../../../types/index.js";
import { APP_MODULE_DIR } from "../../../core/project-layout.js";

export const appModuleTemplate: StaticTemplate = {
	name: "app.module.ts",
	path: APP_MODULE_DIR,
	content: `
import { Module } from "@nestjs/common";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";

@Module({
  imports: [],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
`.trim()
};

export const appControllerTemplate: StaticTemplate = {
	name: "app.controller.ts",
	path: APP_MODULE_DIR,
	content: `
import { Controller, Get } from "@nestjs/common";
import { AppService } from "./app.service";

@Controller()
export class AppController {
  public constructor(private readonly appService: AppService) {}

  @Get()
  public getHello(): string {
    return this.appService.getHello();
  }
}
`.trim()
};

export const appServiceTemplate: StaticTemplate = {
	name: "app.service.ts",
	path: APP_MODULE_DIR,
	content: `
import { Injectable } from "@nestjs/common";

@Injectable()
export class AppService {
  public getHello(): string {
    return "Hello World!";
  }
}
`.trim()
};

export const appTemplates: StaticTemplate[] = [appModuleTemplate, appControllerTemplate, appServiceTemplate];
