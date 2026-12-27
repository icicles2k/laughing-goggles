import { env } from '../../config.js';
import { Colors, embed } from '../../templates.js';
import { command, executor, fail, isStaff } from '../../util.js';

const GROUPS = ['Util', 'Manager', 'Moderation', 'Alts', 'Lockdowns', 'Afk', 'Fun'];

export const Help = command({ name: 'help', group: 'Util', description: 'Shows all available commands.', usage: 'help <command>' }, async (message, args, self) => {
  const staff = isStaff(await executor(message));
  const visible = [...self.container.stores.get('commands').values()].filter((c) => staff || (!c.options.staffOnly && !c.options.ownerOnly && c.name !== 'warnings'));

  if (args.finished) {
    const rows = GROUPS.map((group) => {
      const names = visible.filter((c) => c.options.group === group).map((c) => `**\`${c.name}\`**`).sort();
      return [group, names.join(', ')] as [string, string];
    });
    const list = embed({ color: Colors.info, author: message.client, rows }).setFooter({ text: `Run "${env.prefix}help <command>" for information on a specific command.` });
    return message.channel.send({ embeds: [list] });
  }

  const name = (await args.pick('string')).toLowerCase();
  const target = visible.find((c) => c.name === name || c.aliases.includes(name)) ?? fail('This command does not exist.');
  const { flags, examples, usage, cooldown } = target.options;
  const prefixed = (lines: string[]) => lines.map((line) => env.prefix + line).join('\n');
  await message.channel.send({
    embeds: [
      embed({
        author: message.client,
        title: env.prefix + target.name,
        description: target.description,
        rows: [
          ['Flags', Array.isArray(flags) && flags.map((f) => `--${f}`).join(', ')],
          ['Usage', usage && prefixed([usage])],
          ['Examples', examples && prefixed(examples)],
          ['Aliases', target.aliases.join(', ')],
          ['Cooldown', cooldown ? `${cooldown} seconds` : null]
        ]
      })
    ]
  });
});
