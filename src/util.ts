import { type Args, Command, type MessageCommand, type PreconditionEntryResolvable, UserError } from '@sapphire/framework';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  type EmbedBuilder,
  type Guild,
  type GuildMember,
  type Message,
  type User
} from 'discord.js';
import { env } from './config.js';

export const noop = () => null;
export const fail = (message: string): never => {
  throw new UserError({ identifier: 'fu', message });
};

export const truncate = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 3)}...` : text);
export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
export const unix = (date: Date | number) => Math.floor(Number(date) / 1000);

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
export const MAX_TIMEOUT = 28 * DAY;

const UNITS: Record<string, number> = { s: SECOND, m: MINUTE, h: HOUR, d: DAY, w: 7 * DAY };

export function parseDuration(input: string): number | null {
  const text = input.trim().toLowerCase();
  if (!/^(\d+[smhdw])+$/.test(text)) return null;
  const total = [...text.matchAll(/(\d+)([smhdw])/g)].reduce((sum, [, n, unit]) => sum + Number(n) * UNITS[unit], 0);
  return total > 0 && Number.isSafeInteger(total) ? total : null;
}

const NAMES: [string, number][] = [['month', 30 * DAY], ['week', 7 * DAY], ['day', DAY], ['hour', HOUR], ['minute', MINUTE], ['second', SECOND]];

/** Formats a length of time using its two largest adjacent units. */
export function duration(ms: number): string {
  let rest = Math.round(ms / SECOND) * SECOND;
  // "month" is only used from two months up, so 30 days reads as "4 weeks 2 days".
  const i = NAMES.findIndex(([name, size]) => rest >= size * (name === 'month' ? 2 : 1));
  if (i < 0) return 'less than a second';
  const parts = NAMES.slice(i, i + 2).map(([name, size]) => {
    const value = Math.floor(rest / size);
    rest %= size;
    return value ? plural(value, name) : '';
  });
  return parts.filter(Boolean).join(' ');
}

// ---- permissions ----
const has = (member: GuildMember, roles: string[]) => roles.some((id) => member.roles.cache.has(id));
export const isOwner = (id: string) => env.owners.includes(id);
export const isAdmin = (m: GuildMember) => isOwner(m.id) || has(m, env.seniorRoles);
export const isStaff = (m: GuildMember) => isAdmin(m) || has(m, env.staffRoles) || has(m, env.trialRoles);
export const isTrial = (m: GuildMember) => !isAdmin(m) && has(m, env.trialRoles);

export const executor = (message: Message<true>) => message.member ?? message.guild.members.fetch(message.author.id);
export const fetchMember = (guild: Guild, id: string) => guild.members.fetch(id).catch(noop);

// ---- arguments ----
export async function pickUser(args: Args, verb: string): Promise<User> {
  if (args.finished) fail(`You must provide a target to ${verb}.`);
  const result = await args.pickResult('user');
  return result.unwrapOr(null) ?? fail('You must provide a valid target.');
}

export async function pickMember(args: Args, guild: Guild, verb: string): Promise<GuildMember> {
  const user = await pickUser(args, verb);
  return (await fetchMember(guild, user.id)) ?? fail('Invalid ID. Target may not be in the server.');
}

export async function restText(args: Args, max = 500): Promise<string> {
  const text = (await args.restResult('string')).unwrapOr('').trim();
  if (text.length > max) fail('That text is too long.');
  return text;
}

export const pickReason = async (args: Args) => (await restText(args)) || fail('You must provide a reason.');

export function assertCanModerate(
  by: GuildMember,
  target: GuildMember,
  verb: string,
  capability?: 'moderatable' | 'manageable' | 'bannable' | 'kickable',
  allowBots = false
): void {
  if (target.user.bot && !allowBots) fail(`You cannot ${verb} a bot.`);
  if (target.id === by.id) fail(`You cannot ${verb} yourself.`);
  if (target.id === target.guild.ownerId) fail(`You cannot ${verb} the server owner.`);
  if (by.id !== by.guild.ownerId && target.roles.highest.position >= by.roles.highest.position) {
    fail(`You cannot ${verb} this target because they're a staff member.`);
  }
  if (capability && !target[capability]) fail(`I cannot ${verb} this target.`);
}

// ---- replies ----
export const remove = (message: Message) => message.delete().catch(noop);

export async function send(message: Message, content: string): Promise<Message | null> {
  return message.channel.isSendable() ? message.channel.send({ content, allowedMentions: { parse: [] } }) : null;
}

/** Deletes the command, then confirms in the channel. */
export async function announce(message: Message, content: string): Promise<void> {
  await remove(message);
  await send(message, content);
}

export async function sendTemp(message: Message, content: string, ms = 3000): Promise<void> {
  const reply = await send(message, content).catch(noop);
  setTimeout(() => {
    void remove(message);
    if (reply) void remove(reply);
  }, ms);
}

export const sendDm = (user: User, message: EmbedBuilder): Promise<boolean> =>
  user.send({ embeds: [message] }).then(
    () => true,
    () => false
  );

const button = (id: string, label: string, style: ButtonStyle, disabled = false) =>
  new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style).setDisabled(disabled);

export async function confirm(message: Message<true>, question: string): Promise<boolean> {
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    button('yes', 'Confirm', ButtonStyle.Danger),
    button('no', 'Cancel', ButtonStyle.Secondary)
  );
  const prompt = await message.channel.send({ content: question, components: [row], allowedMentions: { parse: [] } });
  try {
    const click = await prompt.awaitMessageComponent({
      componentType: ComponentType.Button,
      time: 30_000,
      filter: (i) => {
        if (i.user.id === message.author.id) return true;
        void i.reply({ content: 'This is not your prompt.', flags: 'Ephemeral' }).catch(noop);
        return false;
      }
    });
    await click.deferUpdate();
    return click.customId === 'yes';
  } catch {
    return false;
  } finally {
    void remove(prompt);
  }
}

export async function paginate(message: Message<true>, pages: EmbedBuilder[]): Promise<void> {
  let page = 0;
  const view = () => ({
    embeds: [pages.length > 1 ? pages[page].setFooter({ text: `Page ${page + 1} of ${pages.length}` }) : pages[page]],
    components:
      pages.length > 1
        ? [
            new ActionRowBuilder<ButtonBuilder>().addComponents(
              button('prev', '<', ButtonStyle.Primary, page === 0),
              button('next', '>', ButtonStyle.Primary, page === pages.length - 1)
            )
          ]
        : []
  });
  const reply = await message.channel.send(view());
  if (pages.length < 2) return;
  const collector = reply.createMessageComponentCollector({ componentType: ComponentType.Button, time: 60_000 });
  collector.on('collect', async (i) => {
    if (i.user.id !== message.author.id) return void i.reply({ content: 'This is not your component.', flags: 'Ephemeral' }).catch(noop);
    page = Math.min(Math.max(page + (i.customId === 'next' ? 1 : -1), 0), pages.length - 1);
    await i.update(view()).catch(noop);
  });
  collector.on('end', () => void reply.edit({ components: [] }).catch(noop));
}

// ---- command factory ----
declare module '@sapphire/framework' {
  interface CommandOptions {
    group?: string;
    usage?: string;
    examples?: string[];
    staffOnly?: boolean;
    ownerOnly?: boolean;
    cooldown?: number;
  }
  interface Preconditions {
    OwnerOnly: never;
    StaffOnly: never;
    RedisCooldown: { seconds: number };
  }
}

export type Run = (message: Message<true>, args: Args, command: Command, context: MessageCommand.RunContext) => unknown;

export function command(options: Command.Options & { name: string; description: string }, run: Run) {
  return class extends Command {
    public constructor(context: Command.LoaderContext) {
      const preconditions: PreconditionEntryResolvable[] = [];
      if (options.ownerOnly) preconditions.push('OwnerOnly');
      else if (options.staffOnly) preconditions.push('StaffOnly');
      if (options.cooldown) preconditions.push({ name: 'RedisCooldown', context: { seconds: options.cooldown } });
      super(context, { runIn: 'GUILD_ANY', ...options, preconditions });
    }

    public override async messageRun(message: Message, args: Args, context: MessageCommand.RunContext) {
      await run(message as Message<true>, args, this, context);
    }
  };
}
