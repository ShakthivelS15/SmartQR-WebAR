import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { getMediaUrl } from '../lib/storage.js';

const AnalyticsEventSchema = z.object({
  invitationId: z.string().uuid(),
  eventType: z.enum([
    'QR_SCAN',
    'AR_INIT_SUCCESS',
    'AR_INIT_FAIL',
    'TARGET_FOUND',
    'TARGET_LOST',
    'VIDEO_PLAY',
    'VIDEO_COMPLETE',
  ]),
  visitorHash: z.string().max(128).optional(),
  deviceType: z.string().max(64).optional(),
  browser: z.string().max(64).optional(),
  os: z.string().max(64).optional(),
  metadata: z.record(z.any()).optional(),
});

export async function publicRoutes(app: FastifyInstance) {
  // Public AR runtime configuration for customer mobile browser
  app.get('/ar/:slug', async (request, reply) => {
    const { slug } = request.params as { slug: string };

    const invitation = await prisma.invitation.findUnique({
      where: { slug },
      include: {
        image: true,
        video: true,
        arTarget: true,
        arConfiguration: true,
        publishedExp: true,
      },
    });

    if (!invitation || invitation.status !== 'PUBLISHED' || !invitation.publishedExp?.isActive) {
      return reply.code(404).send({ error: 'AR Invitation not found or not published' });
    }

    if (!invitation.image || !invitation.video || !invitation.arTarget?.mindFileKey) {
      return reply.code(503).send({ error: 'AR assets are not ready' });
    }

    return {
      invitation: {
        id: invitation.id,
        title: invitation.title,
        slug: invitation.slug,
        category: invitation.category,
        customerName: invitation.customerName,
        eventDate: invitation.eventDate,
        eventVenue: invitation.eventVenue,
        eventDetails: invitation.eventDetails,
        physicalWidthIn: invitation.physicalWidthIn,
        physicalHeightIn: invitation.physicalHeightIn,
      },
      assets: {
        mindFileUrl: await getMediaUrl(invitation.arTarget.mindFileKey, 3600),
        videoUrl: await getMediaUrl(invitation.video.storageKey, 3600),
        previewImageUrl: invitation.image.previewKey
          ? await getMediaUrl(invitation.image.previewKey, 3600)
          : await getMediaUrl(invitation.image.storageKey, 3600),
      },
      imageAspectRatio: invitation.image.aspectRatio,
      videoAspectRatio: invitation.video.aspectRatio,
      placement: invitation.arConfiguration,
    };
  });

  // Public analytics event ingestion
  app.post('/analytics', async (request, reply) => {
    const parsed = AnalyticsEventSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    await prisma.analytics.create({
      data: {
        invitationId: parsed.data.invitationId,
        eventType: parsed.data.eventType,
        visitorHash: parsed.data.visitorHash,
        deviceType: parsed.data.deviceType,
        browser: parsed.data.browser,
        os: parsed.data.os,
        metadata: parsed.data.metadata as any,
      },
    });

    return reply.code(202).send({ recorded: true });
  });
}
