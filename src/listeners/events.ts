import { Events, Listener, type ListenerErrorPayload, type MessageCommandDeniedPayload, type MessageCommandErrorPayload, UserError } from '@sapphire/framework';
import { duration, remove, sendTemp } from '../util.js';

export class Denied extends Listener<typeof Events.MessageCommandDenied> {
  public constructor(context: Listener.LoaderContext) {
    super(context, { name: 'denied', event: Events.MessageCommandDenied });
  }

  public override async run(error: UserError, { message }: MessageCommandDeniedPayload) {
    if (error.identifier === 'denied') await remove(message);
    if (error.identifier === 'cooldown') {
      const { remaining } = error.context as { remaining: number };
      await sendTemp(message, `Command on cooldown. Try again in **${duration(remaining)}**.`);
    }
  }
}

export class CommandError extends Listener<typeof Events.MessageCommandError> {
  public constructor(context: Listener.LoaderContext) {
    super(context, { name: 'commandError', event: Events.MessageCommandError });
  }

  public override async run(error: unknown, { message, command }: MessageCommandErrorPayload) {
    if (error instanceof UserError) return sendTemp(message, error.message);
    this.container.logger.error(`Command ${command.name} failed:`, error);
    await sendTemp(message, 'Something went wrong while running this command.', 10_000);
  }
}

export class ListenerFailed extends Listener<typeof Events.ListenerError> {
  public constructor(context: Listener.LoaderContext) {
    super(context, { name: 'listenerFailed', event: Events.ListenerError });
  }

  public override run(error: unknown, { piece }: ListenerErrorPayload) {
    this.container.logger.error(`Listener ${piece.name} failed:`, error);
  }
}
