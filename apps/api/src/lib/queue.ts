import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { config } from '../config.js';

export const redisConnection = new Redis(config.redisUrl, {
  maxRetriesPerRequest: null,
});

export const mediaQueue = new Queue('media-processing', {
  connection: redisConnection as any,
});

export const mindarQueue = new Queue('mindar-compilation', {
  connection: redisConnection as any,
});
