import { infractionEmbed } from '../../templates.js';
import { command } from '../../util.js';
import { findCase, staffCase } from '../../helpers/find-case.js';

export const Case = command(
  { ...staffCase, name: 'case', aliases: ['infractioninfo', 'punishinfo', 'caseinfo'], description: 'Shows the details of an infraction.', usage: 'case [id]' },
  async (message, args) => {
    await message.channel.send({ embeds: [infractionEmbed(await findCase(message, args), 'F')] });
  }
);
