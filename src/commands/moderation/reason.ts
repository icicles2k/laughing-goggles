import { Infraction } from '../../db.js';
import { code, dmEmbed } from '../../templates.js';
import { command, noop, pickReason, sendDm } from '../../util.js';
import { findCase, staffCase } from '../../helpers/find-case.js';

export const Reason = command(
  { ...staffCase, name: 'reason', description: 'Changes the reason of an infraction.', usage: 'reason [id] [reason]' },
  async (message, args) => {
    const record = await findCase(message, args);
    const reason = await pickReason(args);
    await Infraction.updateOne({ _id: record._id }, { reason });
    await message.channel.send(`Reason changed. (${code(record._id)})`);
    const user = await message.client.users.fetch(record.userId).catch(noop);
    if (user) await sendDm(user, dmEmbed(message.guild, 'REASON', reason, record._id));
  }
);
