import type { StaticTemplate } from "../../../../../../types/index.js";

export const appModuleTemplate: StaticTemplate = {
	name: "app.module.ts",
	path: "src",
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
	path: "src",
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
	path: "src",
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

export const serviceConstants: StaticTemplate = {
	name: "services.ts",
	path: "src/constants",
	content: `
export const Services = Object.freeze({
  //? Add service tokens here
});
`.trim()
};

export const appTemplates: StaticTemplate[] = [
	appModuleTemplate,
	appControllerTemplate,
	appServiceTemplate,
	serviceConstants
];
