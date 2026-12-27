import { guildConfig, type Step, updateConfig } from '../../db.js';
import { Colors, embed, logAction, who } from '../../templates.js';
import { announce, command, duration, executor, fail, isAdmin, MAX_TIMEOUT, parseDuration, remove } from '../../util.js';

const describe = (s: Step) => `**${s.warns}** active warnings: ${s.action === 'MUTE' ? `mute for ${duration(s.duration ?? 0)}` : s.action.toLowerCase()}`;

export const Escalation = command(
  {
    name: 'escalation',
    aliases: ['ladder'],
    group: 'Manager',
    staffOnly: true,
    description: 'Shows or changes what happens when a member reaches a number of active warnings. Senior staff only to change it.',
    usage: 'escalation | escalation add [warns] [mute|kick|ban] <duration> | escalation remove [warns]',
    examples: ['escalation', 'escalation add 3 mute 1h', 'escalation add 5 kick', 'escalation remove 3']
  },
  async (message, args) => {
    const { guildId } = message;
    const action = args.finished ? 'list' : (await args.pick('string')).toLowerCase();
    const { escalations } = await guildConfig(guildId);
    if (action === 'list') {
      const text = [...escalations].sort((a, b) => a.warns - b.warns).map(describe).join('\n');
      return message.channel.send({
        embeds: [embed({ color: Colors.warning, title: 'Warning ladder', description: text || 'The ladder is empty, so nothing happens automatically.' })]
      });
    }
    if (!isAdmin(await executor(message))) return remove(message);
    if (!['add', 'remove', 'rm'].includes(action)) fail('Use `add`, `remove`, or nothing to show the ladder.');
    const warns = (await args.pickResult('integer', { minimum: 1, maximum: 20 })).unwrapOr(null) ?? fail('Give a number of warnings from 1 to 20.');
    const others = escalations.filter((s) => s.warns !== warns);

    let text: string;
    if (action === 'add') {
      const type = (await args.pickResult('string')).unwrapOr('').toUpperCase();
      if (type !== 'MUTE' && type !== 'KICK' && type !== 'BAN') return fail('The punishment must be `mute`, `kick` or `ban`.');
      let ms: number | null = null;
      if (type === 'MUTE') {
        ms = parseDuration((await args.pickResult('string')).unwrapOr('')) ?? fail('A mute needs a duration (eg. `30m`, `6h`, `2d`).');
        if (ms > MAX_TIMEOUT) fail('A mute can last at most 28 days.');
      }
      const step: Step = { warns, action: type, duration: ms };
      await updateConfig(guildId, { escalations: [...others, step] });
      text = `Saved: ${describe(step)}.`;
    } else {
      if (others.length === escalations.length) fail(`There is no step for ${warns} warnings.`);
      await updateConfig(guildId, { escalations: others });
      text = `Removed the step for **${warns}** warnings.`;
    }
    await announce(message, text);
    await logAction(message.guild, 'Warning Ladder Changed', [['Change', text], ['Changed by', who(message.author.id)]]);
  }
);
