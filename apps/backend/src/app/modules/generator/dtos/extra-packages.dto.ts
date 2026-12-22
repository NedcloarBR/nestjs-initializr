import { ApiProperty } from "@nestjs/swagger";
import { IsBoolean, IsString, Matches } from "class-validator";
import { NPM_PACKAGE_NAME } from "../../../constants/packages/package-name.js";

export class ExtraPackagesDTO {
	@IsString()
	@Matches(NPM_PACKAGE_NAME, { message: "Invalid npm package name" })
	@ApiProperty({ description: "The name of the package", example: "@scope/package" })
	public readonly name!: string;

	@IsString()
	@Matches(/^\d+\.\d+\.\d+(-[\w.-]+)?$/, { message: "Version must be in the format x.y.z or x.y.z-suffix" })
	@ApiProperty({ description: "The version of the package", example: "1.0.0" })
	public readonly version!: string;

	@IsBoolean()
	@ApiProperty({ description: "Whether the package is a dev dependency", example: true })
	public readonly dev!: boolean;
}
