import { randomUUID } from 'node:crypto';
import { Redis } from 'ioredis';
import mongoose, { Schema, model } from 'mongoose';
import { env } from './config.js';

export const redis = new Redis(env.redisUrl);
redis.on('error', (error) => console.error('Redis:', error.message));

export const connect = () => mongoose.connect(env.mongoUrl);
export const disconnect = async () => {
  await mongoose.disconnect();
  redis.disconnect();
};

export const TYPES = ['UNBAN', 'UNMUTE', 'NOTE', 'VERBAL', 'WARN', 'MUTE', 'KICK', 'FILESTRIKE', 'BAN'] as const;
export type Type = (typeof TYPES)[number];

export interface InfractionDoc {
  _id: string;
  guildId: string;
  type: Type;
  source: 'MANUAL' | 'AUTOMOD';
  userId: string;
  moderatorId: string;
  reason: string;
  content?: string | null;
  duration?: number | null;
  endsAt?: Date | null;
  endNotified: boolean;
  createdAt: Date;
  expiresAt?: Date | null;
  purgeAt?: Date | null;
}

const infraction = new Schema<InfractionDoc>(
  {
    _id: String,
    guildId: { type: String, required: true },
    type: { type: String, enum: TYPES, required: true },
    source: { type: String, default: 'MANUAL' },
    userId: { type: String, required: true },
    moderatorId: { type: String, required: true },
    reason: { type: String, required: true },
    content: String,
    duration: Number,
    endsAt: Date,
    endNotified: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
    expiresAt: Date,
    purgeAt: { type: Date, expires: 0 } // MongoDB deletes the record at this time (retention)
  },
  { versionKey: false }
);
infraction.index({ guildId: 1, userId: 1, createdAt: 1 });
infraction.index({ type: 1, endNotified: 1, endsAt: 1 });
export const Infraction = model('Infraction', infraction);

export const Lock = model('Lock', new Schema({ _id: String, guildId: String, previous: String, lockedBy: String }, { versionKey: false }));

const afk = new Schema({ guildId: String, userId: String, reason: String, since: Date }, { versionKey: false });
afk.index({ guildId: 1, userId: 1 }, { unique: true });
export const Afk = model('Afk', afk);

const alts = new Schema({ guildId: String, ids: [String] }, { versionKey: false });
alts.index({ guildId: 1, ids: 1 });
export const AltGroup = model('AltGroup', alts);

const pendingWord = new Schema(
  { _id: String, guildId: String, word: String, severe: Boolean, suggestedBy: String, createdAt: { type: Date, default: Date.now } },
  { versionKey: false }
);
pendingWord.index({ guildId: 1, word: 1 }, { unique: true });
export const PendingWord = model('PendingWord', pendingWord);

const strike = new Schema(
  { _id: String, guildId: String, userId: String, issuerId: String, reason: String, cleared: { type: Boolean, default: false }, createdAt: { type: Date, default: Date.now } },
  { versionKey: false }
);
strike.index({ guildId: 1, userId: 1 });
export const StaffStrike = model('StaffStrike', strike);

export const MODULES = ['duplicate', 'emoji', 'walltext', 'words', 'spam', 'mentions', 'caps', 'invisible', 'scam'] as const;
export type Module = (typeof MODULES)[number];

export interface Step {
  warns: number;
  action: 'MUTE' | 'KICK' | 'BAN';
  duration?: number | null;
}

export interface Config {
  disabled: string[];
  severe: string[];
  filtered: string[];
  escalations: Step[];
}

const FILTERED = 'cracker cunt hoe whore crackhead meth weed heroin cum edging goon gooning thot bussy pussy fap lewd sloot slut horny dick cock prick penis vagina faggot';

export const GuildConfig = model(
  'GuildConfig',
  new Schema(
    {
      _id: String,
      disabled: [String],
      severe: { type: [String], default: ['negro'] },
      filtered: { type: [String], default: FILTERED.split(' ') },
      escalations: [{ _id: false, warns: Number, action: String, duration: Number }]
    },
    { versionKey: false }
  )
);

export async function cached<T>(key: string, load: () => Promise<T>, seconds = 300): Promise<T> {
  const hit = await redis.get(key);
  if (hit !== null) return JSON.parse(hit) as T;
  const value = await load();
  await redis.set(key, JSON.stringify(value), 'EX', seconds);
  return value;
}

export const guildConfig = (guildId: string): Promise<Config> =>
  cached(`cfg:${guildId}`, async () =>
    (await GuildConfig.findByIdAndUpdate(guildId, {}, { upsert: true, returnDocument: 'after' }).lean()) as unknown as Config
  );

export async function updateConfig(guildId: string, update: mongoose.UpdateQuery<unknown>): Promise<Config> {
  await guildConfig(guildId); // creates the document with its default word lists
  await GuildConfig.updateOne({ _id: guildId }, update);
  await redis.del(`cfg:${guildId}`);
  return guildConfig(guildId);
}

type AfkMap = Record<string, { reason: string; since: number }>;

export const afkMap = (guildId: string): Promise<AfkMap> =>
  cached(`afk:${guildId}`, async () =>
    Object.fromEntries((await Afk.find({ guildId }).lean()).map((row) => [row.userId, { reason: row.reason!, since: row.since!.getTime() }]))
  );

export async function setAfk(guildId: string, userId: string, reason: string): Promise<void> {
  await Afk.updateOne({ guildId, userId }, { reason, since: new Date() }, { upsert: true });
  await redis.del(`afk:${guildId}`);
}

/** Clears one user's AFK status, or everyone's when no user is given. */
export async function clearAfk(guildId: string, userId?: string): Promise<number> {
  const { deletedCount } = await Afk.deleteMany(userId ? { guildId, userId } : { guildId });
  await redis.del(`afk:${guildId}`);
  return deletedCount;
}

const RELEASE = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end return 0";

/** Runs fn while holding a Redis lock. Returns false (without running) if the lock is taken. */
export async function locked(key: string, fn: () => Promise<unknown>): Promise<boolean> {
  const token = randomUUID();
  if (!(await redis.set(`lock:${key}`, token, 'PX', 600_000, 'NX'))) return false;
  try {
    await fn();
    return true;
  } finally {
    await redis.eval(RELEASE, 1, `lock:${key}`, token);
  }
}
