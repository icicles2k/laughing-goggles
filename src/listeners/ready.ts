import { Events, Listener } from '@sapphire/framework';
import { ActivityType, type Client } from 'discord.js';
import { prune } from '../automod.js';
import { Infraction, redis } from '../db.js';
import { dmEmbed } from '../templates.js';
import { duration, fetchMember, MINUTE, sendDm } from '../util.js';

const STATUSES = [
  'Playing Minecraft', 'Playing Roblox', 'Playing FM26', 'Watching over the server', 'Watching YouTube', 'Watching Netflix',
  'Watching The Middle', 'Listening to commands', 'Listening to Spotify', 'Listening to Playboi Carti', "Listening to ewosi's new music"
];

/** DMs members whose mute ran out. Each shard only handles its own guilds. */
async function notifyEndedMutes(client: Client<true>): Promise<void> {
  const due = await Infraction.find({ type: 'MUTE', endNotified: false, endsAt: { $lte: new Date() }, guildId: { $in: [...client.guilds.cache.keys()] } })
    .limit(50)
    .lean();
  for (const record of due) {
    const guild = client.guilds.cache.get(record.guildId)!;
    const member = await fetchMember(guild, record.userId);
    if (member?.isCommunicationDisabled()) continue; // a newer mute is still running
    const { modifiedCount } = await Infraction.updateOne({ _id: record._id, endNotified: false }, { endNotified: true });
    if (modifiedCount && member) await sendDm(member.user, dmEmbed(guild, 'UNMUTE', '[Auto] Mute Cleared', record._id));
  }
}

/** Posts "Rebooted in ..." on the shard that can see the channel >reboot was run in. */
async function announceReboot(client: Client<true>): Promise<void> {
  const marker = await redis.get('reboot');
  if (!marker) return;
  const { channelId, startedAt } = JSON.parse(marker) as { channelId: string; startedAt: number };
  const channel = client.channels.cache.get(channelId);
  if (!channel?.isSendable() || !(await redis.del('reboot'))) return;
  await channel.send(`Rebooted in ${duration(Date.now() - startedAt)}.`);
}

export class Ready extends Listener<typeof Events.ClientReady> {
  public constructor(context: Listener.LoaderContext) {
    super(context, { name: 'ready', event: Events.ClientReady, once: true });
  }

  public override run(client: Client<true>) {
    this.container.logger.info(`Logged in as ${client.user.tag} with ${this.container.stores.get('commands').size} commands (shard ${client.shard?.ids[0] ?? 0}).`);

    let status = 0;
    const rotate = () => client.user.setActivity({ name: 'Custom Status', type: ActivityType.Custom, state: STATUSES[status++ % STATUSES.length] });
    rotate();
    setInterval(rotate, 30_000);

    const tick = () => {
      prune();
      notifyEndedMutes(client).catch((error) => this.container.logger.error('Mute notifications failed:', error));
    };
    tick();
    announceReboot(client).catch((error) => this.container.logger.error('Reboot notice failed:', error));
    setInterval(tick, MINUTE);
  }
}
