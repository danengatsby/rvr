import Bull from 'bull';
import { env } from '@/config/env';

const queues = new Map<string, Bull.Queue<unknown>>();

export const createQueue = (name: string) =>
  (queues.get(name) as Bull.Queue<unknown> | undefined) ??
  (() => {
    const queue = new Bull(name, env.REDIS_URL, {
      defaultJobOptions: {
        removeOnComplete: 1000,
      },
    });

    queues.set(name, queue);
    return queue;
  })();
