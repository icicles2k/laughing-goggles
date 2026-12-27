import { guildConfig, type Module, MODULES, updateConfig } from '../../db.js';
import { Colors, embed, logAction, who } from '../../templates.js';
import { announce, command, executor, fail, isAdmin, remove } from '../../util.js';

const ABOUT: Record<Module, string> = {
  duplicate: 'Duplicate messages',
  emoji: 'Excessive emojis',
  walltext: 'Walls of text',
  words: 'Severe and filtered words',
  spam: 'Message bursts',
  mentions: 'Mention spam',
  caps: 'Excessive capital letters',
  invisible: 'Zalgo and invisible characters',
  scam: 'Scam messages and look-alike domains'
};

export const Automods = command(
  {
    name: 'automods',
    aliases: ['automod'],
    group: 'Manager',
    staffOnly: true,
    description: 'Shows the automod modules, or switches one on or off (senior staff only).',
    usage: 'automods <module> <on|off>',
    examples: ['automods', 'automods caps off']
  },
  async (message, args) => {
    if (args.finished) {
      const { disabled } = await guildConfig(message.guildId);
      const lines = MODULES.map((m) => `${disabled.includes(m) ? '🔴' : '🟢'} **${m}**: ${ABOUT[m]}`);
      return message.channel.send({ embeds: [embed({ color: Colors.info, title: 'Automod modules', description: lines.join('\n') })] });
    }
    if (!isAdmin(await executor(message))) return remove(message);
    const name = (await args.pick('string')).toLowerCase() as Module;
    if (!MODULES.includes(name)) fail(`Unknown module. Choose from: ${MODULES.join(', ')}.`);
    const state = (await args.pickResult('string')).unwrapOr('').toLowerCase();
    if (!['on', 'off', 'enable', 'disable'].includes(state)) fail('Say `on` or `off`.');
    const on = state === 'on' || state === 'enable';
    await updateConfig(message.guildId, on ? { $pull: { disabled: name } } : { $addToSet: { disabled: name } });
    await announce(message, `Automod module **${name}** is now **${on ? 'on' : 'off'}**.`);
    await logAction(message.guild, `Automod Module ${on ? 'Enabled' : 'Disabled'}`, [['Module', name, true], ['Changed by', who(message.author.id), true]]);
  }
);
