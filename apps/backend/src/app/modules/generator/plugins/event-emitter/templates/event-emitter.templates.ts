import type { UsageNote } from "../../../core/usage-notes.js";
/** Options of EventEmitterModule.forRoot(); wildcard lets listeners use patterns such as "user.*" */
export const EVENT_EMITTER_OPTIONS = "{ wildcard: true }";

export const EVENT_EMITTER_USAGE: UsageNote = {
	title: "Event Emitter",
	text: "Events stay inside this process: whoever emits one does not know who listens.",
	code: `
import { Injectable } from "@nestjs/common";
import { EventEmitter2, OnEvent } from "@nestjs/event-emitter";

@Injectable()
export class ProfilesService {
  public constructor(private readonly events: EventEmitter2) {}

  public rename(id: string, name: string): void {
    this.events.emit("profile.renamed", { id, name });
  }

  @OnEvent("profile.*", { async: true })
  public onProfileChange(event: { id: string }): void {}
}`
};
