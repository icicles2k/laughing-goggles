import { setAfk } from '../../db.js';
import { command, restText } from '../../util.js';

export const Away = command(
  { name: 'afk', group: 'Afk', cooldown: 5, description: 'Sets you as AFK.', usage: 'afk <reason>', examples: ['afk', 'afk Eating dinner'] },
  async (message, args) => {
    const reason = (await restText(args, 100)).replace(/\s+/g, ' ') || 'AFK';
    await setAfk(message.guildId, message.author.id, reason);
    await message.reply({ content: `Marked you as AFK, reason: **${reason}**`, allowedMentions: { parse: [], repliedUser: false } });
  }
);
