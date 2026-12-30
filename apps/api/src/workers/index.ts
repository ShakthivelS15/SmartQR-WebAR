import { Worker } from 'bullmq';
import sharp from 'sharp';
import { prisma } from '../lib/prisma.js';
import { redisConnection } from '../lib/queue.js';
import { getObjectBuffer } from '../lib/storage.js';

/**
 * Isolated MindAR target quality & compilation worker.
 * Evaluates image contrast/feature suitability and marks compilation status.
 * Note: MindAR's OfflineCompiler can also be run in headless browser or browser-side
 * and uploaded via POST /api/media/invitations/:id/mind-target.
 */
const mindarWorker = new Worker(
  'mindar-compilation',
  async (job) => {
    const { invitationId, storageKey, jobRecordId } = job.data as {
      invitationId: string;
      storageKey: string;
      jobRecordId: string;
    };

    await prisma.processingJob.update({
      where: { id: jobRecordId },
      data: { status: 'ACTIVE', attempts: { increment: 1 } },
    });

    try {
      const imageBuffer = await getObjectBuffer(storageKey);
      const stats = await sharp(imageBuffer).stats();
      const avgStdDev =
        stats.channels.reduce((acc, c) => acc + c.stdev, 0) / Math.max(stats.channels.length, 1);

      // Heuristic feature-richness score [0..1] based on image contrast/detail
      const qualityScore = Number(Math.min(1, avgStdDev / 64).toFixed(2));
      const qualityNotes =
        qualityScore >= 0.45
          ? 'Good feature contrast for MindAR tracking'
          : 'Low contrast detected; consider higher-detail artwork for better tracking';

      await prisma.arTarget.update({
        where: { invitationId },
        data: {
          qualityScore,
          qualityNotes,
        },
      });

      await prisma.processingJob.update({
        where: { id: jobRecordId },
        data: { status: 'COMPLETED' },
      });
    } catch (err: any) {
      await prisma.processingJob.update({
        where: { id: jobRecordId },
        data: { status: 'FAILED', errorMessage: err?.message || 'Worker error' },
      });
      await prisma.arTarget.update({
        where: { invitationId },
        data: { status: 'FAILED', errorMessage: err?.message || 'Compilation failed' },
      });
      throw err;
    }
  },
  { connection: redisConnection as any }
);

mindarWorker.on('failed', (job, err) => {
  console.error(`MindAR job ${job?.id} failed:`, err);
});

console.log('MindAR compilation worker started.');
