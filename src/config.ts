try { process.loadEnvFile(); } catch { /* no .env file: use the real environment */ }

const problems: string[] = [];
const get = (name: string, fallback = '') => process.env[name]?.trim() || fallback;

/** Also accepts the variable names the older version of the bot used. */
const alias = (name: string, old: string) => (get(name) || !get(old) ? name : old);

function required(name: string): string {
  if (!get(name)) problems.push(`${name} is missing`);
  return get(name);
}

function ids(name: string, mustExist = false): string[] {
  const list = get(name).split(',').map((id) => id.trim()).filter(Boolean);
  if (mustExist && !list.length) problems.push(`${name} is missing`);
  for (const id of list) if (!/^\d{17,20}$/.test(id)) problems.push(`${name}: "${id}" is not a Discord ID`);
  return list;
}

function int(name: string, fallback: number): number {
  const value = Number(get(name, String(fallback)));
  if (!Number.isInteger(value) || value < 0) problems.push(`${name} must be a non-negative whole number`);
  return value;
}

export const env = {
  token: required(alias('TOKEN', 'DISCORD_TOKEN')),
  prefix: get(alias('PREFIX', 'COMMAND_PREFIX'), '>'),
  owners: ids(alias('OWNER_ID', 'OWNER_IDS'), true),
  staffRoles: ids('STAFF_ROLE_IDS'),
  seniorRoles: ids('SENIOR_STAFF_ROLE_IDS'),
  trialRoles: ids(alias('TRIAL_STAFF_ROLE_ID', 'TRIAL_STAFF_ROLE_IDS')),
  modLogChannel: ids('MOD_LOG_CHANNEL_ID', true)[0],
  messageLogChannel: ids('MESSAGE_LOG_CHANNEL_ID')[0],
  mongoUrl: get('MONGO_URL', 'mongodb://127.0.0.1:27017/fu'),
  redisUrl: get('REDIS_URL', 'redis://127.0.0.1:6379'),
  shards: get('SHARDS', 'auto') === 'auto' ? ('auto' as const) : int('SHARDS', 1),
  retentionDays: int('INFRACTION_RETENTION_DAYS', 90),
  logLevel: get('LOG_LEVEL', 'info').toLowerCase(),
  apiKey: get('API_KEY'),
  apiHost: get('API_HOST', '127.0.0.1'),
  apiPort: int('API_PORT', 3000)
};

if (problems.length) {
  console.error(`Fix these settings and start again:\n - ${problems.join('\n - ')}`);
  process.exit(1);
}
