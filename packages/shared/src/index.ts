import { z } from 'zod';

export const InvitationCategoryEnum = z.enum([
  'WEDDING',
  'ENGAGEMENT',
  'BIRTHDAY',
  'RECEPTION',
  'BABY_SHOWER',
  'CORPORATE',
  'CUSTOM',
]);
export type InvitationCategory = z.infer<typeof InvitationCategoryEnum>;

export const InvitationStatusEnum = z.enum([
  'DRAFT',
  'PROCESSING',
  'READY',
  'PUBLISHED',
  'ARCHIVED',
  'FAILED',
]);
export type InvitationStatus = z.infer<typeof InvitationStatusEnum>;

export const VideoFitModeEnum = z.enum(['CONTAIN', 'COVER', 'CUSTOM_CROP']);
export type VideoFitMode = z.infer<typeof VideoFitModeEnum>;

export const TrackingLostBehaviorEnum = z.enum(['PAUSE', 'HIDE', 'KEEP_PLAYING']);
export type TrackingLostBehavior = z.infer<typeof TrackingLostBehaviorEnum>;

export const CreateInvitationSchema = z.object({
  title: z.string().min(2).max(120),
  slug: z
    .string()
    .min(3)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain only lowercase letters, numbers, and hyphens')
    .optional(),
  category: InvitationCategoryEnum.default('WEDDING'),
  customerName: z.string().min(1).max(120),
  eventDate: z.string().optional(),
  eventVenue: z.string().max(200).optional(),
  eventDetails: z.string().max(2000).optional(),
  physicalWidthIn: z.number().positive().max(100).default(5),
  physicalHeightIn: z.number().positive().max(100).default(7),
});
export type CreateInvitationInput = z.infer<typeof CreateInvitationSchema>;

export const UpdatePlacementSchema = z.object({
  normX: z.number().min(0).max(1),
  normY: z.number().min(0).max(1),
  normWidth: z.number().positive().max(1),
  normHeight: z.number().positive().max(1),
  rotationDeg: z.number().min(-360).max(360).default(0),
  scale: z.number().positive().max(5).default(1),
  aspectLocked: z.boolean().default(true),
  fitMode: VideoFitModeEnum.default('CONTAIN'),
  autoplay: z.boolean().default(true),
  mutedByDefault: z.boolean().default(true),
  loop: z.boolean().default(true),
  trackingLostBehavior: TrackingLostBehaviorEnum.default('PAUSE'),
});
export type UpdatePlacementInput = z.infer<typeof UpdatePlacementSchema>;

/**
 * Convert pixel coordinates on a reference image into normalized [0..1] coordinates.
 */
export function pixelsToNormalized(
  pixelRect: { x: number; y: number; width: number; height: number },
  targetWidth: number,
  targetHeight: number
) {
  if (targetWidth <= 0 || targetHeight <= 0) {
    throw new Error('Target dimensions must be positive');
  }
  return {
    normX: Number((pixelRect.x / targetWidth).toFixed(6)),
    normY: Number((pixelRect.y / targetHeight).toFixed(6)),
    normWidth: Number((pixelRect.width / targetWidth).toFixed(6)),
    normHeight: Number((pixelRect.height / targetHeight).toFixed(6)),
  };
}

/**
 * Convert normalized [0..1] top-left coordinates into MindAR/A-Frame 3D plane coordinates.
 * MindAR normalizes the target image width to 1.0 in 3D space, centered at (0, 0, 0),
 * with height = 1 / imageAspectRatio (i.e. targetHeight / targetWidth).
 */
export function normalizedToMindARPlane(
  placement: {
    normX: number;
    normY: number;
    normWidth: number;
    normHeight: number;
    rotationDeg: number;
    scale: number;
  },
  imageAspectRatio: number // width / height
) {
  const targetPlaneHeight = 1 / imageAspectRatio;
  const planeWidth = placement.normWidth * placement.scale;
  const planeHeight = placement.normHeight * targetPlaneHeight * placement.scale;

  // Center of the video in normalized [0..1] space
  const centerNormX = placement.normX + placement.normWidth / 2;
  const centerNormY = placement.normY + placement.normHeight / 2;

  // Convert to A-Frame coordinates (origin at center, +X right, +Y up)
  const posX = centerNormX - 0.5;
  const posY = (0.5 - centerNormY) * targetPlaneHeight;

  return {
    position: { x: Number(posX.toFixed(6)), y: Number(posY.toFixed(6)), z: 0.002 },
    width: Number(planeWidth.toFixed(6)),
    height: Number(planeHeight.toFixed(6)),
    rotationZ: -placement.rotationDeg,
  };
}
