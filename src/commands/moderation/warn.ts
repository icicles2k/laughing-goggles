import { locked } from '../../db.js';
import { act } from '../../helpers/act.js';
import { escalate } from '../../moderation.js';
import { assertCanModerate, command, executor, fail, pickMember, pickReason } from '../../util.js';

/** Using one of these as the command name fills in the reason. */
const SHORTCUTS: { names: string[]; reason: string; expiresInDays?: number }[] = [
  { names: ['beg'], reason: 'Constantly begging for Nitro or other items.' },
  { names: ['bypass'], reason: 'Spelling words differently and/or editing punctuation to bypass the filter or sending a message with bypass via media attachments.' },
  { names: ['chain'], reason: 'Chaining lyrics, words or phrases.' },
  { names: ['ad'], reason: 'Unsolicited advertising in DMs.' }, // "dm" already belongs to senddm
  { names: ['giveaway', 'gw'], reason: '[GW] Trolling giveaway hosts.', expiresInDays: 180 },
  { names: ['lang'], reason: 'Speaking in a foreign language.' },
  { names: ['inappropriate', 'inap'], reason: 'Sending or implying a topic that is not suitable for younger users and/or is against the rules by messages, emojis images or other means.' }
];

export const Warn = command(
  {
    name: 'warn',
    aliases: ['w', ...SHORTCUTS.flatMap((s) => s.names)],
    group: 'Moderation',
    staffOnly: true,
    description: `Warns a target. Shortcuts with a ready-made reason: ${SHORTCUTS.map((s) => s.names[0]).join(', ')}.`,
    usage: 'warn [user] [reason]',
    examples: ['warn 792168652563808306 spamming', 'bypass 792168652563808306']
  },
  async (message, args, _command, context) => {
    const shortcut = SHORTCUTS.find((s) => s.names.includes(context.commandName.toLowerCase()));
    const member = await pickMember(args, message.guild, 'warn');
    assertCanModerate(await executor(message), member, 'warn');
    const reason = shortcut?.reason ?? (await pickReason(args));
    const ran = await locked(`ladder:${member.id}`, async () => {
      await act(message, 'WARN', 'Warned', { user: member.user, member, reason, expiresInDays: shortcut?.expiresInDays });
      await escalate(member, message.client.user);
    });
    if (!ran) fail('Whoops! Double warn prevented.');
  }
);
