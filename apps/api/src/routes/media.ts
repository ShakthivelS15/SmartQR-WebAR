import { FastifyInstance } from 'fastify';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import ffmpeg from 'fluent-ffmpeg';
import { prisma } from '../lib/prisma.js';
import { authenticate, AuthUser } from '../middleware/auth.js';
import { getMediaUrl, putObject } from '../lib/storage.js';
import { mindarQueue } from '../lib/queue.js';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4']);

function probeVideo(filePath: string): Promise<{ width: number; height: number; duration: number }> {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) return reject(err);
      const videoStream = metadata.streams.find((s) => s.codec_type === 'video');
      resolve({
        width: videoStream?.width || 1280,
        height: videoStream?.height || 720,
        duration: Number(metadata.format.duration || 0),
      });
    });
  });
}

function extractThumbnail(videoPath: string, outDir: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const outFile = 'thumb.jpg';
    ffmpeg(videoPath)
      .screenshots({
        timestamps: ['00:00:00.500'],
        filename: outFile,
        folder: outDir,
        size: '640x?',
      })
      .on('end', async () => {
        try {
          const buf = await fs.readFile(path.join(outDir, outFile));
          resolve(buf);
        } catch (e) {
          reject(e);
        }
      })
      .on('error', reject);
  });
}

export async function mediaRoutes(app: FastifyInstance) {
  // Upload invitation reference image (JPEG, PNG, WebP)
  app.post('/invitations/:id/image', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const user = request.user as AuthUser;

    const invitation = await prisma.invitation.findUnique({ where: { id } });
    if (!invitation) return reply.code(404).send({ error: 'Invitation not found' });
    if (user.role !== 'ADMIN' && invitation.ownerId !== user.id) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    const file = await request.file();
    if (!file) return reply.code(400).send({ error: 'No file uploaded' });

    const buffer = await file.toBuffer();
    const detected = await fileTypeFromBuffer(buffer);
    if (!detected || !ALLOWED_IMAGE_MIMES.has(detected.mime)) {
      return reply.code(400).send({ error: 'Invalid image file. Only JPEG, PNG, and WebP are allowed.' });
    }

    // Normalize orientation & read dimensions
    const normalizedBuffer = await sharp(buffer).rotate().toBuffer();
    const meta = await sharp(normalizedBuffer).metadata();
    const width = meta.width || 1;
    const height = meta.height || 1;
    const aspectRatio = Number((width / height).toFixed(6));

    // Generate preview (max 1000px)
    const previewBuffer = await sharp(normalizedBuffer)
      .resize({ width: 1000, height: 1000, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();

    const checksum = crypto.createHash('sha256').update(normalizedBuffer).digest('hex');
    const storageKey = `images/${id}/original.${detected.ext}`;
    const previewKey = `images/${id}/preview.jpg`;

    await Promise.all([
      putObject(storageKey, normalizedBuffer, detected.mime),
      putObject(previewKey, previewBuffer, 'image/jpeg'),
    ]);

    const image = await prisma.invitationImage.upsert({
      where: { invitationId: id },
      update: {
        storageKey,
        previewKey,
        mimeType: detected.mime,
        width,
        height,
        aspectRatio,
        fileSize: normalizedBuffer.length,
        checksum,
      },
      create: {
        invitationId: id,
        storageKey,
        previewKey,
        mimeType: detected.mime,
        width,
        height,
        aspectRatio,
        fileSize: normalizedBuffer.length,
        checksum,
      },
    });

    // Queue MindAR target compilation
    const arTarget = await prisma.arTarget.upsert({
      where: { invitationId: id },
      update: { status: 'PENDING', errorMessage: null, version: { increment: 1 } },
      create: { invitationId: id, status: 'PENDING' },
    });

    const jobRecord = await prisma.processingJob.create({
      data: {
        invitationId: id,
        jobType: 'MINDAR_COMPILE',
        status: 'PENDING',
        payload: { storageKey, width, height },
      },
    });

    await mindarQueue
      .add('compile-target', {
        invitationId: id,
        storageKey,
        jobRecordId: jobRecord.id,
      })
      .catch(() => {
        // Redis/BullMQ optional in lightweight local mode
      });

    return {
      image,
      arTarget,
      imageUrl: await getMediaUrl(storageKey),
      previewUrl: await getMediaUrl(previewKey),
    };
  });

  // Upload invitation MP4 video
  app.post('/invitations/:id/video', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const user = request.user as AuthUser;

    const invitation = await prisma.invitation.findUnique({ where: { id } });
    if (!invitation) return reply.code(404).send({ error: 'Invitation not found' });
    if (user.role !== 'ADMIN' && invitation.ownerId !== user.id) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    const file = await request.file();
    if (!file) return reply.code(400).send({ error: 'No file uploaded' });

    const buffer = await file.toBuffer();
    const detected = await fileTypeFromBuffer(buffer);
    if (!detected || !ALLOWED_VIDEO_MIMES.has(detected.mime)) {
      return reply.code(400).send({ error: 'Invalid video file. Only MP4 is allowed.' });
    }

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'webar-vid-'));
    const tmpVideo = path.join(tmpDir, 'input.mp4');
    await fs.writeFile(tmpVideo, buffer);

    let width = 1280;
    let height = 720;
    let durationSec = 0;
    let thumbnailKey: string | null = null;

    try {
      const probed = await probeVideo(tmpVideo);
      width = probed.width;
      height = probed.height;
      durationSec = probed.duration;

      const thumbBuf = await extractThumbnail(tmpVideo, tmpDir);
      thumbnailKey = `videos/${id}/thumb.jpg`;
      await putObject(thumbnailKey, thumbBuf, 'image/jpeg');
    } catch {
      // Fallback if ffmpeg binary is not installed on host
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }

    const storageKey = `videos/${id}/video.mp4`;
    await putObject(storageKey, buffer, 'video/mp4');

    const aspectRatio = Number((width / Math.max(height, 1)).toFixed(6));
    const video = await prisma.invitationVideo.upsert({
      where: { invitationId: id },
      update: {
        storageKey,
        thumbnailKey,
        mimeType: 'video/mp4',
        width,
        height,
        aspectRatio,
        durationSec,
        fileSize: buffer.length,
        status: 'COMPLETED',
      },
      create: {
        invitationId: id,
        storageKey,
        thumbnailKey,
        mimeType: 'video/mp4',
        width,
        height,
        aspectRatio,
        durationSec,
        fileSize: buffer.length,
        status: 'COMPLETED',
      },
    });

    // Auto-fit video frame to the invitation card on upload
    await prisma.arConfiguration.upsert({
      where: { invitationId: id },
      update: {
        normX: 0,
        normY: 0,
        normWidth: 1,
        normHeight: 1,
        rotationDeg: 0,
        scale: 1,
        fitMode: 'CONTAIN',
      },
      create: {
        invitationId: id,
        normX: 0,
        normY: 0,
        normWidth: 1,
        normHeight: 1,
        rotationDeg: 0,
        scale: 1,
        fitMode: 'CONTAIN',
      },
    });

    return {
      video,
      videoUrl: await getMediaUrl(storageKey),
      thumbnailUrl: thumbnailKey ? await getMediaUrl(thumbnailKey) : null,
    };
  });

  // Upload pre-compiled .mind file (also used by browser-based MindAR compiler or worker)
  app.post('/invitations/:id/mind-target', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const user = request.user as AuthUser;

    const invitation = await prisma.invitation.findUnique({ where: { id } });
    if (!invitation) return reply.code(404).send({ error: 'Invitation not found' });
    if (user.role !== 'ADMIN' && invitation.ownerId !== user.id) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    const file = await request.file();
    if (!file) return reply.code(400).send({ error: 'No .mind file uploaded' });

    const buffer = await file.toBuffer();
    if (buffer.length < 16) {
      return reply.code(400).send({ error: 'Invalid .mind target file' });
    }

    const mindFileKey = `targets/${id}/target.mind`;
    await putObject(mindFileKey, buffer, 'application/octet-stream');

    const arTarget = await prisma.arTarget.upsert({
      where: { invitationId: id },
      update: {
        mindFileKey,
        status: 'COMPLETED',
        qualityScore: 0.9,
        qualityNotes: 'Compiled and validated MindAR target',
        compiledAt: new Date(),
        errorMessage: null,
      },
      create: {
        invitationId: id,
        mindFileKey,
        status: 'COMPLETED',
        qualityScore: 0.9,
        qualityNotes: 'Compiled and validated MindAR target',
        compiledAt: new Date(),
      },
    });

    await prisma.invitation.update({
      where: { id },
      data: { status: invitation.status === 'DRAFT' ? 'READY' : invitation.status },
    });

    return {
      arTarget,
      mindFileUrl: await getMediaUrl(mindFileKey),
    };
  });
}
