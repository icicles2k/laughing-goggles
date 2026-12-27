import { randomInt } from 'node:crypto';
import type { Guild, GuildMember, User } from 'discord.js';
import { env } from './config.js';
import { AltGroup, guildConfig, Infraction, type InfractionDoc, type Type } from './db.js';
import { dmEmbed, infractionEmbed, modLog, type Row } from './templates.js';
import { DAY, duration, sendDm, truncate } from './util.js';

export interface Punish {
  guild: Guild;
  user: User;
  member?: GuildMember | null;
  moderator: User;
  reason: string;
  source?: 'MANUAL' | 'AUTOMOD';
  content?: string;
  durationMs?: number;
  expiresInDays?: number;
  deleteMessageSeconds?: number;
  dmRows?: Row[];
}

export const newId = () => `${randomInt(1, 10)}${Array.from({ length: 18 }, () => randomInt(10)).join('')}`;
const DEFAULT_EXPIRY: Partial<Record<Type, number>> = { WARN: 30, VERBAL: 1, MUTE: 30 };

/** The Discord side of each punishment. Types not listed only create a record. */
const APPLY: Partial<Record<Type, (o: Punish, audit: string) => Promise<unknown>>> = {
  MUTE: (o, audit) => o.member!.timeout(o.durationMs!, audit),
  UNMUTE: (o, audit) => o.member!.timeout(null, audit),
  KICK: (o, audit) => o.member!.kick(audit),
  BAN: (o, audit) => o.guild.members.ban(o.user.id, { reason: audit, deleteMessageSeconds: o.deleteMessageSeconds ?? 0 }),
  UNBAN: (o, audit) => o.guild.members.unban(o.user.id, audit)
};

export async function punish(type: Type, o: Punish): Promise<InfractionDoc> {
  const days = o.expiresInDays ?? DEFAULT_EXPIRY[type];
  const expiresAt = days ? new Date(Date.now() + days * DAY) : null;
  const record = (
    await Infraction.create({
      _id: newId(),
      guildId: o.guild.id,
      type,
      source: o.source,
      userId: o.user.id,
      moderatorId: o.moderator.id,
      reason: o.reason,
      content: o.content,
      duration: o.durationMs,
      endsAt: o.durationMs ? new Date(Date.now() + o.durationMs) : null,
      expiresAt,
      purgeAt: expiresAt && env.retentionDays ? new Date(expiresAt.getTime() + env.retentionDays * DAY) : null
    })
  ).toObject();

  const notify = async () => {
    // Banned users who were never in the server cannot be messaged.
    if (type === 'NOTE' || type === 'VERBAL' || type === 'UNBAN' || type === 'FILESTRIKE' || (type === 'BAN' && !o.member)) return;
    const rows: Row[] = [...(o.dmRows ?? [])];
    const lasts = o.durationMs ?? (type === 'WARN' && days ? days * DAY : 0);
    if (lasts) rows.push(['Expires', duration(lasts)]);
    await sendDm(o.user, dmEmbed(o.guild, type, o.reason, record._id, rows));
  };

  // Kicked and banned users must be messaged while they are still in the server.
  const dmFirst = type === 'KICK' || type === 'BAN';
  if (dmFirst) await notify();
  try {
    await APPLY[type]?.(o, truncate(`${o.reason} (by ${o.moderator.username})`, 512));
  } catch (error) {
    await Infraction.deleteOne({ _id: record._id });
    throw error;
  }
  if (type === 'UNMUTE') await Infraction.updateMany({ guildId: o.guild.id, userId: o.user.id, type: 'MUTE' }, { endNotified: true });
  if (!dmFirst) await notify();
  if (type !== 'NOTE') await modLog(o.guild, infractionEmbed(record));
  return record;
}

export const notExpired = () => ({ $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] });

export const countWarns = (guildId: string, userId: string, sinceMs?: number) =>
  Infraction.countDocuments({ guildId, userId, type: 'WARN', ...(sinceMs ? { createdAt: { $gte: new Date(Date.now() - sinceMs) } } : notExpired()) });

/** Applies the configured step (if any) for the member's current number of warns. */
export async function escalate(member: GuildMember, moderator: User): Promise<void> {
  const warns = await countWarns(member.guild.id, member.id);
  const step = (await guildConfig(member.guild.id)).escalations.find((s) => s.warns === warns);
  if (!step) return;
  const possible = { MUTE: member.moderatable, KICK: member.kickable, BAN: member.bannable }[step.action];
  if (!possible) return void console.warn(`Escalation cannot ${step.action.toLowerCase()} ${member.id}: my role is not high enough.`);
  await punish(step.action, {
    guild: member.guild,
    user: member.user,
    member,
    moderator,
    reason: `Accumulating ${warns} warnings within 30 days.`,
    durationMs: step.action === 'MUTE' ? (step.duration ?? undefined) : undefined
  });
}

// ---- alts: each group document is one set of linked accounts ----
export async function findAlts(guildId: string, userId: string): Promise<string[]> {
  const group = await AltGroup.findOne({ guildId, ids: userId }).lean();
  return group?.ids.filter((id) => id !== userId) ?? [];
}

export async function linkAlts(guildId: string, a: string, b: string): Promise<boolean> {
  const groups = await AltGroup.find({ guildId, ids: { $in: [a, b] } }).lean();
  if (groups.some((g) => g.ids.includes(a) && g.ids.includes(b))) return false;
  const ids = [...new Set([a, b, ...groups.flatMap((g) => g.ids)])];
  await AltGroup.deleteMany({ _id: { $in: groups.map((g) => g._id) } });
  await AltGroup.create({ guildId, ids });
  return true;
}

export async function clearAlts(guildId: string, userId: string): Promise<number> {
  const count = (await findAlts(guildId, userId)).length;
  if (count > 1) await AltGroup.updateOne({ guildId, ids: userId }, { $pull: { ids: userId } });
  else await AltGroup.deleteOne({ guildId, ids: userId });
  return count;
}
