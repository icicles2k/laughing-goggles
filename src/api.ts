import { timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage } from 'node:http';
import type { ShardingManager } from 'discord.js';
import mongoose from 'mongoose';
import { normalizeWord } from './automod.js';
import { env } from './config.js';
import { guildConfig, Infraction, MODULES, redis, updateConfig } from './db.js';
import { MAX_TIMEOUT, parseDuration } from './util.js';

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
const bad = (message: string): never => {
  throw new HttpError(400, message);
};

async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 100_000) throw new HttpError(413, 'Body too large');
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    /* reported below */
  }
  return bad('Body must be a JSON object');
}

const strings = (value: unknown, name: string): string[] =>
  Array.isArray(value) && value.every((v) => typeof v === 'string') ? value : bad(`${name} must be a list of strings`);

/** Validates each editable setting. Anything not listed here cannot be changed. */
const SETTINGS: Record<string, (value: unknown) => unknown> = {
  disabled: (v) => strings(v, 'disabled').map((m) => ((MODULES as readonly string[]).includes(m) ? m : bad(`Unknown module "${m}"`))),
  severe: (v) => words(v, 'severe'),
  filtered: (v) => words(v, 'filtered'),
  escalations: (v) => {
    if (!Array.isArray(v)) return bad('escalations must be a list');
    return v.map((step) => {
      const { warns, action, duration } = (step ?? {}) as Record<string, unknown>;
      if (!Number.isInteger(warns) || (warns as number) < 1 || (warns as number) > 20) bad('warns must be 1-20');
      if (action !== 'MUTE' && action !== 'KICK' && action !== 'BAN') bad('action must be MUTE, KICK or BAN');
      const ms = action === 'MUTE' ? parseDuration(String(duration)) : null;
      if (action === 'MUTE' && (!ms || ms > MAX_TIMEOUT)) bad('A MUTE step needs a duration such as "6h" (28d at most)');
      return { warns, action, duration: ms };
    });
  }
};

const words = (value: unknown, name: string) =>
  strings(value, name).map((word) => {
    const clean = normalizeWord(word);
    return /^[a-z0-9 ]{2,40}$/.test(clean) ? clean : bad(`Invalid word "${word}"`);
  });

type Handler = (params: string[], req: IncomingMessage, query: URLSearchParams) => Promise<unknown>;

function routes(manager: ShardingManager): [method: string, path: RegExp, handler: Handler][] {
  const GUILD = '^/guilds/(\\d{17,20})';

  return [
    ['GET', /^\/stats$/, async () => ({
      shards: await manager.broadcastEval((c) => ({ id: c.shard!.ids[0], guilds: c.guilds.cache.size, ping: c.ws.ping, ready: c.isReady() }))
    })],
    ['GET', new RegExp(`${GUILD}/infractions$`), async ([guildId], _req, query) => {
      const userId = query.get('userId');
      const limit = Math.min(Math.max(Number(query.get('limit')) || 50, 1), 200);
      return Infraction.find({ guildId, ...(userId && { userId }) }).sort({ createdAt: -1 }).limit(limit).lean();
    }],
    ['GET', new RegExp(`${GUILD}/infractions/(\\d+)$`), async ([guildId, id]) => {
      const record = await Infraction.findOne({ _id: id, guildId }).lean();
      if (!record) throw new HttpError(404, 'Not found');
      return record;
    }],
    ['GET', new RegExp(`${GUILD}/config$`), ([guildId]) => guildConfig(guildId)],
    ['PATCH', new RegExp(`${GUILD}/config$`), async ([guildId], req) => {
      const update = Object.fromEntries(
        Object.entries(await body(req)).map(([key, value]) => [key, Object.hasOwn(SETTINGS, key) ? SETTINGS[key](value) : bad(`Unknown setting "${key}"`)])
      );
      return updateConfig(guildId, update);
    }]
  ];
}

function authorised(header = ''): boolean {
  const given = Buffer.from(header);
  const expected = Buffer.from(`Bearer ${env.apiKey}`);
  return !!env.apiKey && given.length === expected.length && timingSafeEqual(given, expected);
}

export function startApi(manager: ShardingManager) {
  const table = routes(manager);

  return createServer(async (req, res) => {
    const reply = (status: number, data: unknown) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');

      if (url.pathname === '/health') {
        const shards = await manager.broadcastEval((c) => c.isReady()).catch(() => [] as boolean[]);
        const ok = shards.length > 0 && shards.every(Boolean) && mongoose.connection.readyState === 1 && redis.status === 'ready';
        return reply(ok ? 200 : 503, { ok });
      }
      if (!authorised(req.headers.authorization)) return reply(401, { error: 'Unauthorized' });

      for (const [method, path, handler] of table) {
        const match = method === req.method && url.pathname.match(path);
        if (match) return reply(200, await handler(match.slice(1), req, url.searchParams));
      }
      reply(404, { error: 'Not found' });
    } catch (error) {
      if (error instanceof HttpError) return reply(error.status, { error: error.message });
      console.error('API error:', error);
      reply(500, { error: 'Internal error' });
    }
  }).listen(env.apiPort, env.apiHost, () => console.log(`API listening on ${env.apiHost}:${env.apiPort}`));
}
