import { type InfractionDoc, locked, type Type } from '../db.js';
import { findAlts, punish, type Punish } from '../moderation.js';
import { code } from '../templates.js';
import { announce, duration, fail } from '../util.js';
import { type Message } from 'discord.js';

/** Shared ending: lock against double actions, punish, then confirm with any known alts. */
export async function act(message: Message<true>, type: Type, verb: string, options: Omit<Punish, 'guild' | 'moderator'>, after?: () => Promise<unknown>) {
  const ran = await locked(`${type}:${options.user.id}`, async () => {
    const record: InfractionDoc = await punish(type, { ...options, guild: message.guild, moderator: message.author });
    const alts = await findAlts(message.guildId, options.user.id);
    let note = '';
    if (alts.length) {
      note = `\n-# This target has the following alts registered: ${alts.slice(0, 3).map((id) => `<@${id}>`).join(', ')}`;
      if (alts.length > 3) note += ` and +${alts.length - 3}`;
    }
    const time = options.durationMs ? ` (${duration(options.durationMs)})` : '';
    await announce(message, `${verb} <@${options.user.id}>.${time} (${code(record._id)})${note}`);
    await after?.();
  });
  if (!ran) fail(`Whoops! Double ${type.toLowerCase()} prevented.`);
}
