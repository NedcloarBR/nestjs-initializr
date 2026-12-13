import { BOOTSTRAP_ORDER, type BootstrapStep } from "../../../core/bootstrap-steps.js";

/** The helpers must exist before the modules that use them are created */
export const toolkitStep: BootstrapStep = {
	order: BOOTSTRAP_ORDER.helpers,
	beforeCreate: true,
	imports: ['import { registerHelpers } from "@nedcloarbr/nestjs-toolkit";'],
	call: "await registerHelpers({ verbose: true });"
};
