import { type Command, Precondition, type PreconditionContext } from '@sapphire/framework';
import type { Message } from 'discord.js';
import { redis } from '../db.js';
import { fetchMember, isOwner, isStaff } from '../util.js';

export class OwnerOnly extends Precondition {
  public constructor(context: Precondition.LoaderContext) {
    super(context, { name: 'OwnerOnly' });
  }

  public override messageRun(message: Message) {
    return isOwner(message.author.id) ? this.ok() : this.error({ identifier: 'denied' });
  }
}

export class StaffOnly extends Precondition {
  public constructor(context: Precondition.LoaderContext) {
    super(context, { name: 'StaffOnly' });
  }

  public override async messageRun(message: Message) {
    if (isOwner(message.author.id)) return this.ok();
    const member = message.guild && (message.member ?? (await fetchMember(message.guild, message.author.id)));
    return member && isStaff(member) ? this.ok() : this.error({ identifier: 'denied' });
  }
}

export class RedisCooldown extends Precondition {
  public constructor(context: Precondition.LoaderContext) {
    super(context, { name: 'RedisCooldown' });
  }

  public override async messageRun(message: Message, command: Command, context: PreconditionContext) {
    const key = `cd:${command.name}:${message.author.id}`;
    if (await redis.set(key, 1, 'EX', Number(context.seconds), 'NX')) return this.ok();
    return this.error({ identifier: 'cooldown', context: { remaining: Math.max(await redis.pttl(key), 0) } });
  }
}
