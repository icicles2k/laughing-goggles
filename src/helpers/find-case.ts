import { Infraction, type InfractionDoc } from '../db.js';
import { fail } from '../util.js';
import { type Args } from '@sapphire/framework';
import { type Message } from 'discord.js';

export async function findCase(message: Message<true>, args: Args): Promise<InfractionDoc> {
  const id = (await args.pickResult('string')).unwrapOr(null) ?? fail('You must provide an infraction ID.');
  return (await Infraction.findOne({ _id: id.trim(), guildId: message.guildId }).lean()) ?? fail('There was no infraction found with this ID.');
}

export const staffCase = { group: 'Moderation', staffOnly: true } as const;
