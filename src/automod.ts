import type { GuildMember, Message } from 'discord.js';
import { type Config, guildConfig, Infraction, type Module } from './db.js';
import { countWarns, punish } from './moderation.js';
import { DAY, fetchMember, HOUR, isStaff, MINUTE, noop, plural, remove } from './util.js';

const LIMITS = { duplicates: 3, burst: 5, burstMs: 5000, mentions: 5, capsLetters: 12, capsRatio: 0.7, invisible: 5, emojis: 7, lines: 6, chars: 2000 };
const ESCALATE = { recentMs: 5 * MINUTE, recentWarns: 2, recentMute: 4 * HOUR, activeWarns: 3, activeMute: 6 * HOUR, severeMute: 6 * HOUR, monthlyMutes: 5, month: 30 * DAY };

type Kind = Exclude<Module, 'words'> | 'severe' | 'filtered';

// [reason stored on the record, notice shown to the member]
const RULES: Record<Kind, [string, string]> = {
  scam: ['Sending a scam message.', 'your message looks like a scam, so you have been muted. If your account was hacked, change your password now.'],
  spam: ['Sending messages too fast.', 'slow down, you are sending messages too fast.'],
  duplicate: ['Sending duplicate messages.', 'you are not allowed to send duplicate messages.'],
  mentions: ['Mention spam.', 'you are not allowed to mention that many people at once.'],
  invisible: ['Sending zalgo or invisible characters.', 'you are not allowed to send zalgo or invisible characters.'],
  caps: ['Excessive capital letters.', 'please do not shout with excessive capital letters.'],
  emoji: ['Excessive emojis.', 'you are not allowed to send excessive emojis.'],
  walltext: ['Sending "walls" of spam or chaining messages.', 'you are not allowed to send walls of text.'],
  severe: ['Use of racist and or homophobic terms.', 'you are not allowed to send prohibited words.'],
  filtered: ['Use of prohibited words.', 'you are not allowed to send prohibited words.']
};

const SCAM_DOMAINS = [
  /\b(?:dlscord|disc0rd|discorcl|discrod|dicsord|d1scord|dscord|discorb)\.[a-z]{2,}/i,
  /discord[-.]?(?:gifts?|nitro|promo|airdrop|app)\.(?!com\b|gg\b|net\b|media\b)[a-z]{2,}/i,
  /st[e3]amcomm?un(?:l|nn|it[yi])[a-z]*\.[a-z]{2,}/i,
  /steam(?:gift|nitro|powered)[a-z]*\.[a-z]{2,}/i
];
const SCAM_PHRASES = [
  /free\s+(?:discord\s+)?nitro/i,
  /(?:nitro|steam)[^\n]{0,40}(?:gift|giveaway|airdrop)/i,
  /(?:gift|giveaway|airdrop)[^\n]{0,40}(?:nitro|steam)/i,
  /claim\s+(?:your|the|a)\s+(?:gift|reward|prize|nitro|airdrop)/i,
  /you(?:'|\u2019)?ve\s+been\s+(?:gifted|selected|chosen)/i,
  /(?:wallet|seed\s+phrase)[^\n]{0,30}(?:verify|connect|validate)/i
];
const HAS_LINK = /https?:\/\/|\b[a-z0-9-]+\.(?:com|net|org|gg|gift|xyz|ru|click|link|app|co|io)\b/i;
const INVISIBLE = /[\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u00AD\u180E]/gu;
const EMOJI = /<a?:\w+:\d+>|\p{Extended_Pictographic}/gu;
const SWAPS: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's' };

export const normalizeWord = (text: string) =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036F\u200B-\u200F\u2060\uFEFF]/g, '')
    .replace(/[013457@$]/g, (c) => SWAPS[c] ?? c)
    .replace(/\s+/g, ' ')
    .trim();

const hasWord = (text: string, words: string[]) =>
  words.length > 0 && new RegExp(`(?<![a-z])(?:${words.join('|')})(?:s|es|z|ing|ed|er|ers)?(?![a-z])`).test(text);

// Sliding windows are per process; a guild always stays on one shard.
const recent = new Map<string, { text: string; at: number }[]>();

export function prune(): void {
  for (const [key, list] of recent) if (Date.now() - list[list.length - 1].at > MINUTE) recent.delete(key);
}

function track(message: Message<true>): { spam: boolean; duplicate: boolean } {
  const key = `${message.guildId}:${message.author.id}`;
  const now = Date.now();
  const list = (recent.get(key) ?? []).filter((m) => now - m.at <= MINUTE);
  const text = message.content;
  const duplicate = !!text.trim() && list.filter((m) => m.text === text).length >= LIMITS.duplicates;
  list.push({ text, at: now });
  recent.set(key, list);
  const spam = list.filter((m) => now - m.at <= LIMITS.burstMs).length >= LIMITS.burst;
  if (spam) recent.delete(key);
  return { spam, duplicate };
}

interface Violation {
  kind: Kind;
}

export function detect(message: Message<true>, config: Config): Violation | null {
  const { content } = message;
  const on = (module: Module) => !config.disabled.includes(module);
  const hit = (kind: Kind): Violation => ({ kind });

  const plain = content.normalize('NFKC');
  const scam = SCAM_DOMAINS.some((r) => r.test(plain)) || ((HAS_LINK.test(plain) || message.mentions.everyone) && SCAM_PHRASES.some((r) => r.test(plain)));
  if (on('scam') && scam) return hit('scam');

  const { spam, duplicate } = track(message);
  if (on('spam') && spam) return hit('spam');
  if (on('duplicate') && duplicate) return hit('duplicate');

  if (on('mentions') && message.mentions.users.size + message.mentions.roles.size > LIMITS.mentions) return hit('mentions');
  if (on('invisible') && (/\p{M}{4,}/u.test(content) || (content.match(INVISIBLE) ?? []).length >= LIMITS.invisible)) return hit('invisible');

  const letters = content.replace(/https?:\/\/\S+|<[@#:][^>]+>|:\w+:/g, '').replace(/[^\p{L}]/gu, '');
  if (on('caps') && letters.length >= LIMITS.capsLetters && letters.replace(/[^\p{Lu}]/gu, '').length / letters.length >= LIMITS.capsRatio) return hit('caps');
  if (on('emoji') && (content.match(EMOJI) ?? []).length > LIMITS.emojis) return hit('emoji');
  if (on('walltext') && (content.split('\n').length > LIMITS.lines || content.length > LIMITS.chars)) return hit('walltext');

  if (on('words')) {
    const text = normalizeWord(content);
    if (hasWord(text, config.severe)) return hit('severe');
    if (hasWord(text, config.filtered)) return hit('filtered');
  }
  return null;
}

const busy = new Set<string>();

export async function automod(message: Message): Promise<void> {
  if (!message.inGuild() || message.author.bot || message.webhookId || message.system) return;
  const member = message.member ?? (await fetchMember(message.guild, message.author.id));
  if (!member || isStaff(member)) return;
  const config = await guildConfig(message.guildId);
  const violation = detect(message, config);
  if (violation) await enforce(message, member, violation);
}

async function enforce(message: Message<true>, member: GuildMember, { kind }: Violation): Promise<void> {
  await remove(message);
  if (busy.has(member.id)) return; // while one violation is handled, further messages are only deleted
  busy.add(member.id);
  try {
    const [reason, notice] = RULES[kind];
    const warning = kind === 'scam' ? '' : ' Continuing will result in a mute.';
    const sent = await message.channel
      .send({ content: `<@${member.id}>, ${notice}${warning}`, allowedMentions: { users: [member.id] } })
      .catch(noop);
    if (sent) setTimeout(() => void remove(sent), 5000);

    const base = { guild: message.guild, user: member.user, member, moderator: message.client.user, source: 'AUTOMOD' as const };
    if (kind === 'severe' || kind === 'scam') {
      return await mute({ ...base, content: message.content, reason: `[Automod] ${reason}` }, ESCALATE.severeMute);
    }
    await punish('WARN', { ...base, content: message.content, reason: `[Automod] ${reason}`, expiresInDays: 1 });

    const escalated = (text: string) => ({ ...base, content: message.content, reason: `[Automod] ${text}` });
    if ((await countWarns(member.guild.id, member.id, ESCALATE.recentMs)) >= ESCALATE.recentWarns) {
      await mute(escalated(`Exceeding ${plural(ESCALATE.recentWarns, 'warn')} within 5 minutes.`), ESCALATE.recentMute);
    } else if ((await countWarns(member.guild.id, member.id)) >= ESCALATE.activeWarns) {
      await mute(escalated(`Exceeding ${ESCALATE.activeWarns} warnings.`), ESCALATE.activeMute);
    } else if ((await monthlyMutes(member)) >= ESCALATE.monthlyMutes) {
      await ban(base);
    }
  } finally {
    busy.delete(member.id);
  }
}

type Base = Omit<Parameters<typeof punish>[1], 'reason'> & { member: GuildMember };

const monthlyMutes = (member: GuildMember) =>
  Infraction.countDocuments({
    guildId: member.guild.id,
    userId: member.id,
    type: 'MUTE',
    source: 'AUTOMOD',
    createdAt: { $gte: new Date(Date.now() - ESCALATE.month) }
  });

async function mute(o: Base & { reason: string }, durationMs: number): Promise<void> {
  if (!o.member.moderatable) return void console.warn(`Automod cannot mute ${o.member.id}: my role is not high enough.`);
  const left = ESCALATE.monthlyMutes - (await monthlyMutes(o.member)) - 1;
  const info =
    left > 0
      ? `You have ${plural(left, 'more automute')} left this month before you get banned.`
      : 'This was your last automute this month. Your next violation will get you banned.';
  await punish('MUTE', { ...o, durationMs, dmRows: [['Additional Information', info]] });
  if (left <= 0) await ban(o);
}

async function ban(o: Base): Promise<void> {
  if (!o.member.bannable) return void console.warn(`Automod cannot ban ${o.member.id}: my role is not high enough.`);
  await punish('BAN', { ...o, content: undefined, reason: `[Automod] Exceeding ${ESCALATE.monthlyMutes} automod mutes within a month.` });
}
