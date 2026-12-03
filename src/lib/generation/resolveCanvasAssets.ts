/**
 * Resolve CanvasDraft assets: Iconify → Recraft fallback for icons,
 * gpt-image-2 for photos, Recraft for illustrations. Failures become a
 * visible placeholder src with a warning.
 * Author: Mike
 */
import { uploadUserAsset } from '../../../api/_lib/userAssets';
import { AI_IMAGE_RECRAFT_STANDARD_MODEL } from '../aiImageOptions';
import {
  getIconifyIconSrcFromId,
  searchIconifyIcons,
} from '../iconifyIcons';
import type { ProjectType } from '../projectCatalog';
import { nearestSupportedAspectRatio } from './artboard';
import type { CanvasDraftAsset } from './canvasDraftSchema';
import { buildIconQueryCandidates } from './iconQueryCandidates';
import { generateImageAsset } from './imageGen';
import { RASTER_IMAGE_MODEL } from './imageModels';
import { generateSvgAsset } from './svgGen';

const LOG_PREFIX = '[resolveCanvasAssets]';

/** Minimal grey tile — always visible so failed assets are obvious in the editor. */
export const CANVAS_ASSET_PLACEHOLDER_SRC =
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">` +
      `<rect width="256" height="256" fill="#e8eaed"/>` +
      `<rect x="48" y="48" width="160" height="160" rx="12" fill="none" stroke="#9aa0a6" stroke-width="4" stroke-dasharray="12 8"/>` +
      `<text x="128" y="136" text-anchor="middle" fill="#5f6368" font-family="Arial,sans-serif" font-size="22">Asset</text>` +
      `</svg>`,
  );

export type ResolveCanvasAssetParams = {
  asset: CanvasDraftAsset;
  frame: { width: number; height: number };
  jobId: string;
  projectType: ProjectType;
  userId: string;
};

export type ResolvedCanvasAsset = {
  id: string;
  src: string;
  warning?: string;
};

/**
 * Walk the similarity-ordered keyword list and take the first Iconify hit.
 * Generating an icon costs a model call, so an exhausted list is the only reason to fall back.
 */
async function resolveIconSrc(asset: CanvasDraftAsset): Promise<{ query: string; src: string } | null> {
  const candidates = buildIconQueryCandidates(asset);

  for (const query of candidates) {
    try {
      const hits = await searchIconifyIcons(query, 32);
      for (const hit of hits) {
        const src = getIconifyIconSrcFromId(hit);
        if (src) {
          return { query, src };
        }
      }
    } catch (error) {
      console.warn(`${LOG_PREFIX} Iconify search failed`, {
        assetId: asset.id,
        query,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  console.info(`${LOG_PREFIX} Iconify missed every keyword`, {
    assetId: asset.id,
    candidates,
  });
  return null;
}

async function generateAndUploadSvg(params: {
  asset: CanvasDraftAsset;
  aspectRatio: string;
  assetType: 'icon' | 'illustration';
  jobId: string;
  userId: string;
}): Promise<string> {
  const svg = await generateSvgAsset({
    aspectRatio: params.assetType === 'icon' ? '1:1' : params.aspectRatio,
    assetType: params.assetType,
    model: AI_IMAGE_RECRAFT_STANDARD_MODEL,
    prompt: params.asset.prompt,
    style: 'auto',
  });
  return uploadUserAsset({
    bytes: svg.bytes,
    jobId: params.jobId,
    kind: 'other',
    mediaType: svg.mediaType,
    prompt: params.asset.prompt,
    source: 'ai',
    userId: params.userId,
  });
}

async function generateAndUploadPhoto(params: {
  asset: CanvasDraftAsset;
  aspectRatio: string;
  jobId: string;
  projectType: ProjectType;
  userId: string;
}): Promise<string> {
  const image = await generateImageAsset({
    aspectRatio: params.aspectRatio,
    fileFormat: 'png',
    model: RASTER_IMAGE_MODEL,
    projectType: params.projectType,
    prompt: params.asset.prompt,
    quality: '1k',
  });
  if (!image) {
    throw new Error(`Photo asset "${params.asset.id}" generation returned no image`);
  }
  return uploadUserAsset({
    bytes: Buffer.from(image.base64, 'base64'),
    jobId: params.jobId,
    kind: 'hero',
    mediaType: image.mediaType,
    prompt: params.asset.prompt,
    source: 'ai',
    userId: params.userId,
  });
}

/**
 * Resolve one draft asset to a canvas-ready src. Never throws — failures become
 * the placeholder with a warning.
 */
export async function resolveCanvasAsset(
  params: ResolveCanvasAssetParams,
): Promise<ResolvedCanvasAsset> {
  const { asset, frame } = params;
  const aspectRatio = nearestSupportedAspectRatio(frame.width, frame.height);

  try {
    if (asset.kind === 'icon') {
      const iconify = await resolveIconSrc(asset);
      if (iconify) {
        return { id: asset.id, src: iconify.src };
      }
      const src = await generateAndUploadSvg({
        asset,
        aspectRatio,
        assetType: 'icon',
        jobId: params.jobId,
        userId: params.userId,
      });
      return {
        id: asset.id,
        src,
        warning: `Icon "${asset.id}" not found on Iconify; generated a vector fallback.`,
      };
    }

    if (asset.kind === 'illustration') {
      const src = await generateAndUploadSvg({
        asset,
        aspectRatio,
        assetType: 'illustration',
        jobId: params.jobId,
        userId: params.userId,
      });
      return { id: asset.id, src };
    }

    const src = await generateAndUploadPhoto({
      asset,
      aspectRatio,
      jobId: params.jobId,
      projectType: params.projectType,
      userId: params.userId,
    });
    return { id: asset.id, src };
  } catch (error) {
    console.error(`${LOG_PREFIX} Asset resolution failed; using placeholder`, {
      assetId: asset.id,
      kind: asset.kind,
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      id: asset.id,
      src: CANVAS_ASSET_PLACEHOLDER_SRC,
      warning: `Asset "${asset.id}" (${asset.kind}) failed; left a placeholder for you to replace.`,
    };
  }
}

export async function resolveCanvasAssets(
  params: Omit<ResolveCanvasAssetParams, 'asset' | 'frame'> & {
    assets: CanvasDraftAsset[];
    resolveFrame: (asset: CanvasDraftAsset) => { width: number; height: number };
  },
): Promise<{ resolved: Map<string, string>; warnings: string[] }> {
  const settled = await Promise.all(
    params.assets.map(async (asset) =>
      resolveCanvasAsset({
        asset,
        frame: params.resolveFrame(asset),
        jobId: params.jobId,
        projectType: params.projectType,
        userId: params.userId,
      }),
    ),
  );

  const resolved = new Map<string, string>();
  const warnings: string[] = [];
  for (const entry of settled) {
    resolved.set(entry.id, entry.src);
    if (entry.warning) {
      warnings.push(entry.warning);
    }
  }
  return { resolved, warnings };
}
