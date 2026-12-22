import type { UsageNote } from "../../../core/usage-notes.js";

export const CQRS_USAGE: UsageNote = {
	title: "CQRS",
	text: "Commands, queries and events go through the buses of `@nestjs/cqrs`. List the handlers in the providers of their module.",
	code: `
import { Injectable } from "@nestjs/common";
import { Command, CommandBus, CommandHandler, type ICommandHandler } from "@nestjs/cqrs";

export class CloseAccountCommand extends Command<void> {
  public constructor(public readonly accountId: string) {
    super();
  }
}

@CommandHandler(CloseAccountCommand)
export class CloseAccountHandler implements ICommandHandler<CloseAccountCommand> {
  public async execute({ accountId }: CloseAccountCommand): Promise<void> {}
}

@Injectable()
export class AccountsService {
  public constructor(private readonly commands: CommandBus) {}

  public close(accountId: string): Promise<void> {
    return this.commands.execute(new CloseAccountCommand(accountId));
  }
}`
};
