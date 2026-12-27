import { type Type } from '../db.js';
import { assertCanModerate, command, executor, pickMember, pickReason } from '../util.js';
import { act } from './act.js';
import { type Args } from '@sapphire/framework';
import { type GuildMember, type Message } from 'discord.js';

/** Commands that target a server member and need a reason. */
export function memberCommand(
  name: string,
  aliases: string[],
  type: Type,
  verb: string,
  capability?: 'kickable',
  after?: (message: Message<true>, member: GuildMember) => Promise<unknown>
) {
  return command(
    {
      name,
      aliases,
      group: 'Moderation',
      staffOnly: true,
      description: `Gives a ${name} to a target.`,
      usage: `${name} [user] [reason]`,
      examples: [`${name} 792168652563808306 spamming`]
    },
    async (message, args: Args) => {
      const member = await pickMember(args, message.guild, name);
      assertCanModerate(await executor(message), member, name, capability);
      const reason = await pickReason(args);
      await act(message, type, verb, { user: member.user, member, reason }, after && (() => after(message, member)));
    }
  );
}
