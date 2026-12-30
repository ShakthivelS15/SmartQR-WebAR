import { FastifyInstance } from 'fastify';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import {
  CreateInvitationSchema,
  UpdatePlacementSchema,
} from '@webar/shared';
import { prisma } from '../lib/prisma.js';
import { authenticate, AuthUser } from '../middleware/auth.js';
import { getMediaUrl, putObject } from '../lib/storage.js';
import { config } from '../config.js';

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) +
    '-' +
    crypto.randomBytes(2).toString('hex')
  );
}

export async function invitationRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate);

  // Dashboard summary stats
  app.get('/dashboard/stats', async (request) => {
    const user = request.user as AuthUser;
    const whereOwner = user.role === 'ADMIN' ? {} : { ownerId: user.id };

    const [
      totalInvitations,
      activeInvitations,
      publishedInvitations,
      totalQrScans,
      totalVideoPlays,
      pendingJobs,
      failedCompilations,
    ] = await Promise.all([
      prisma.invitation.count({ where: whereOwner }),
      prisma.invitation.count({ where: { ...whereOwner, status: { not: 'ARCHIVED' } } }),
      prisma.invitation.count({ where: { ...whereOwner, status: 'PUBLISHED' } }),
      prisma.analytics.count({
        where: { eventType: 'QR_SCAN', invitation: whereOwner },
      }),
      prisma.analytics.count({
        where: { eventType: 'VIDEO_PLAY', invitation: whereOwner },
      }),
      prisma.processingJob.count({
        where: { status: { in: ['PENDING', 'ACTIVE'] }, invitation: whereOwner },
      }),
      prisma.arTarget.count({
        where: { status: 'FAILED', invitation: whereOwner },
      }),
    ]);

    return {
      totalInvitations,
      activeInvitations,
      publishedInvitations,
      totalQrScans,
      totalVideoPlays,
      pendingJobs,
      failedCompilations,
    };
  });

  // List invitations
  app.get('/', async (request) => {
    const user = request.user as AuthUser;
    const whereOwner = user.role === 'ADMIN' ? {} : { ownerId: user.id };

    const invitations = await prisma.invitation.findMany({
      where: whereOwner,
      include: {
        image: true,
        video: true,
        arTarget: true,
        arConfiguration: true,
        qrCode: true,
      },
      orderBy: { updatedAt: 'desc' },
    });

    return { invitations };
  });

  // Get single invitation with signed/accessible media URLs
  app.get('/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const user = request.user as AuthUser;

    const invitation = await prisma.invitation.findUnique({
      where: { id },
      include: {
        image: true,
        video: true,
        arTarget: true,
        arConfiguration: true,
        qrCode: true,
        processingJobs: { orderBy: { createdAt: 'desc' }, take: 10 },
      },
    });

    if (!invitation) return reply.code(404).send({ error: 'Invitation not found' });
    if (user.role !== 'ADMIN' && invitation.ownerId !== user.id) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    const mediaUrls: Record<string, string | null> = {
      imageUrl: invitation.image ? await getMediaUrl(invitation.image.storageKey) : null,
      previewUrl: invitation.image?.previewKey
        ? await getMediaUrl(invitation.image.previewKey)
        : null,
      videoUrl: invitation.video ? await getMediaUrl(invitation.video.storageKey) : null,
      thumbnailUrl: invitation.video?.thumbnailKey
        ? await getMediaUrl(invitation.video.thumbnailKey)
        : null,
      mindFileUrl: invitation.arTarget?.mindFileKey
        ? await getMediaUrl(invitation.arTarget.mindFileKey)
        : null,
      qrPngUrl: invitation.qrCode?.pngKey
        ? await getMediaUrl(invitation.qrCode.pngKey)
        : null,
      qrSvgUrl: invitation.qrCode?.svgKey
        ? await getMediaUrl(invitation.qrCode.svgKey)
        : null,
    };

    return { invitation, mediaUrls };
  });

  // Create invitation
  app.post('/', async (request, reply) => {
    const parsed = CreateInvitationSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const user = request.user as AuthUser;
    const slug = parsed.data.slug || slugify(parsed.data.title);

    const invitation = await prisma.invitation.create({
      data: {
        ownerId: user.id,
        title: parsed.data.title,
        slug,
        category: parsed.data.category,
        customerName: parsed.data.customerName,
        eventDate: parsed.data.eventDate ? new Date(parsed.data.eventDate) : null,
        eventVenue: parsed.data.eventVenue,
        eventDetails: parsed.data.eventDetails,
        physicalWidthIn: parsed.data.physicalWidthIn,
        physicalHeightIn: parsed.data.physicalHeightIn,
        arConfiguration: {
          create: {},
        },
      },
      include: { arConfiguration: true },
    });

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        invitationId: invitation.id,
        action: 'INVITATION_CREATED',
        ipAddress: request.ip,
      },
    });

    return reply.code(201).send({ invitation });
  });

  // Update invitation metadata
  app.patch('/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const user = request.user as AuthUser;
    const parsed = CreateInvitationSchema.partial().safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const existing = await prisma.invitation.findUnique({ where: { id } });
    if (!existing) return reply.code(404).send({ error: 'Invitation not found' });
    if (user.role !== 'ADMIN' && existing.ownerId !== user.id) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    const updated = await prisma.invitation.update({
      where: { id },
      data: {
        ...parsed.data,
        eventDate: parsed.data.eventDate ? new Date(parsed.data.eventDate) : undefined,
        version: { increment: 1 },
      },
    });

    return { invitation: updated };
  });

  // Delete invitation
  app.delete('/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const user = request.user as AuthUser;
    const existing = await prisma.invitation.findUnique({ where: { id } });
    if (!existing) return reply.code(404).send({ error: 'Invitation not found' });
    if (user.role !== 'ADMIN' && existing.ownerId !== user.id) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    await prisma.invitation.delete({ where: { id } });
    return { deleted: true };
  });

  // Duplicate invitation
  app.post('/:id/duplicate', async (request, reply) => {
    const { id } = request.params as { id: string };
    const user = request.user as AuthUser;
    const existing = await prisma.invitation.findUnique({
      where: { id },
      include: { arConfiguration: true },
    });
    if (!existing) return reply.code(404).send({ error: 'Invitation not found' });
    if (user.role !== 'ADMIN' && existing.ownerId !== user.id) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    const copy = await prisma.invitation.create({
      data: {
        ownerId: user.id,
        title: `${existing.title} (Copy)`,
        slug: slugify(existing.title),
        category: existing.category,
        customerName: existing.customerName,
        eventDate: existing.eventDate,
        eventVenue: existing.eventVenue,
        eventDetails: existing.eventDetails,
        physicalWidthIn: existing.physicalWidthIn,
        physicalHeightIn: existing.physicalHeightIn,
        arConfiguration: existing.arConfiguration
          ? {
              create: {
                normX: existing.arConfiguration.normX,
                normY: existing.arConfiguration.normY,
                normWidth: existing.arConfiguration.normWidth,
                normHeight: existing.arConfiguration.normHeight,
                rotationDeg: existing.arConfiguration.rotationDeg,
                scale: existing.arConfiguration.scale,
                aspectLocked: existing.arConfiguration.aspectLocked,
                fitMode: existing.arConfiguration.fitMode,
                autoplay: existing.arConfiguration.autoplay,
                mutedByDefault: existing.arConfiguration.mutedByDefault,
                loop: existing.arConfiguration.loop,
                trackingLostBehavior: existing.arConfiguration.trackingLostBehavior,
              },
            }
          : { create: {} },
      },
    });

    return reply.code(201).send({ invitation: copy });
  });

  // Save visual video placement configuration
  app.put('/:id/placement', async (request, reply) => {
    const { id } = request.params as { id: string };
    const user = request.user as AuthUser;
    const parsed = UpdatePlacementSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const existing = await prisma.invitation.findUnique({ where: { id } });
    if (!existing) return reply.code(404).send({ error: 'Invitation not found' });
    if (user.role !== 'ADMIN' && existing.ownerId !== user.id) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    const arConfiguration = await prisma.arConfiguration.upsert({
      where: { invitationId: id },
      update: parsed.data,
      create: { invitationId: id, ...parsed.data },
    });

    return { arConfiguration };
  });

  // Generate or regenerate QR code (high-res PNG & SVG)
  app.post('/:id/qr', async (request, reply) => {
    const { id } = request.params as { id: string };
    const user = request.user as AuthUser;
    const existing = await prisma.invitation.findUnique({ where: { id } });
    if (!existing) return reply.code(404).send({ error: 'Invitation not found' });
    if (user.role !== 'ADMIN' && existing.ownerId !== user.id) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    const targetUrl = `${config.publicAppUrl}/ar/${existing.slug}`;
    const pngBuffer = await QRCode.toBuffer(targetUrl, {
      type: 'png',
      width: 1200,
      margin: 2,
      errorCorrectionLevel: 'H',
    });
    const svgString = await QRCode.toString(targetUrl, {
      type: 'svg',
      margin: 2,
      errorCorrectionLevel: 'H',
    });

    const pngKey = `qr/${id}/qr-v${existing.version}.png`;
    const svgKey = `qr/${id}/qr-v${existing.version}.svg`;

    await Promise.all([
      putObject(pngKey, pngBuffer, 'image/png'),
      putObject(svgKey, Buffer.from(svgString, 'utf-8'), 'image/svg+xml'),
    ]);

    const qrCode = await prisma.qrCode.upsert({
      where: { invitationId: id },
      update: { targetUrl, pngKey, svgKey, version: { increment: 1 } },
      create: { invitationId: id, targetUrl, pngKey, svgKey },
    });

    return {
      qrCode,
      qrPngUrl: await getMediaUrl(pngKey),
      qrSvgUrl: await getMediaUrl(svgKey),
    };
  });

  // Publish / Unpublish invitation
  app.post('/:id/publish', async (request, reply) => {
    const { id } = request.params as { id: string };
    const { publish } = (request.body as { publish?: boolean }) ?? { publish: true };
    const user = request.user as AuthUser;

    const invitation = await prisma.invitation.findUnique({
      where: { id },
      include: {
        image: true,
        video: true,
        arTarget: true,
        arConfiguration: true,
      },
    });
    if (!invitation) return reply.code(404).send({ error: 'Invitation not found' });
    if (user.role !== 'ADMIN' && invitation.ownerId !== user.id) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    if (publish) {
      if (!invitation.image || !invitation.video || !invitation.arTarget?.mindFileKey) {
        return reply.code(400).send({
          error: 'Invitation must have a reference image, video, and compiled MindAR target before publishing',
        });
      }

      await prisma.publishedExperience.upsert({
        where: { invitationId: id },
        update: {
          slug: invitation.slug,
          isActive: true,
          configJson: {
            imageAspectRatio: invitation.image.aspectRatio,
            placement: invitation.arConfiguration,
          } as any,
        },
        create: {
          invitationId: id,
          slug: invitation.slug,
          isActive: true,
          configJson: {
            imageAspectRatio: invitation.image.aspectRatio,
            placement: invitation.arConfiguration,
          } as any,
        },
      });
    } else {
      await prisma.publishedExperience.updateMany({
        where: { invitationId: id },
        data: { isActive: false },
      });
    }

    const updated = await prisma.invitation.update({
      where: { id },
      data: { status: publish ? 'PUBLISHED' : 'READY' },
    });

    return { invitation: updated };
  });
}
