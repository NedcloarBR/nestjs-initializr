import { ApiProperty } from "@nestjs/swagger";
import { IsIn, IsNotEmpty, IsOptional, IsString, Matches } from "class-validator";
import { NODE_VERSIONS, type NodeVersion } from "../../../constants/nest-versions.js";

export class PackageJsonMetadataDTO {
	@IsString()
	@IsNotEmpty()
	@Matches(/^(?:@[a-z0-9-*~][a-z0-9-._~]*\/)?[a-z0-9-*~][a-z0-9-._~]*$/)
	@ApiProperty({ description: "The name of the package", example: "@scope/package" })
	public readonly name!: string;

	@IsString()
	@IsOptional()
	@ApiProperty({ description: "The description of the package", example: "A brief description of the package" })
	public readonly description?: string;

	@IsString()
	@IsIn(NODE_VERSIONS, { message: `Node version must be one of the following: ${NODE_VERSIONS.join(", ")}` })
	@ApiProperty({ description: "The Node.js version to use", example: "20" })
	public readonly nodeVersion!: NodeVersion;
}
