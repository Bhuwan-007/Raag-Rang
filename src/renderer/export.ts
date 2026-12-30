import { VISUALS_CONFIG } from '../config/visuals';
import type { StrokeEvent } from '../contracts';
import { PaintPipeline, type Stamp } from './canvasRenderer';

export type ExportPngOptions = {
  events: readonly StrokeEvent[];
  seed: number;
  size?: number;
  raagLabel?: string;
  signature?: string;
  paperColor?: string;
  inkColor?: string;
  headingFont?: string;
};

export function replayEventsToStamps(
  events: readonly StrokeEvent[],
  seed: number,
  size: number,
  inkColor?: string,
): Stamp[] {
  const stamps: Stamp[] = [];
  const pipeline = new PaintPipeline({
    width: size,
    height: size,
    seed,
    inkColor,
    sink: (s) => stamps.push(s),
  });
  for (const event of events) {
    pipeline.push(event);
    pipeline.tick(event.t);
  }
  const lastT = events[events.length - 1]?.t ?? 0;
  pipeline.tick(lastT + VISUALS_CONFIG.stroke.phraseEndTaperMs + 20);
  return stamps;
}

/**
 * Re-renders the StrokeEvent log at high resolution onto an offscreen canvas
 * and exports a PNG Blob with optional raag stamp and signature.
 */
export async function exportHighResPNG(
  options: ExportPngOptions,
): Promise<Blob> {
  const size = options.size ?? 2048;
  const styles =
    typeof getComputedStyle === 'function' && typeof document !== 'undefined'
      ? getComputedStyle(document.documentElement)
      : null;

  const paperColor =
    options.paperColor ??
    (styles?.getPropertyValue('--paper').trim() ||
      VISUALS_CONFIG.fallbackColors.paper);
  const inkColor =
    options.inkColor ??
    (styles?.getPropertyValue('--ink').trim() ||
      VISUALS_CONFIG.fallbackColors.ink);
  const headingFont =
    options.headingFont ??
    (styles?.getPropertyValue('--font-heading').trim() || 'Georgia, serif');

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not create offscreen 2D context for PNG export.');
  }

  ctx.fillStyle = paperColor;
  ctx.fillRect(0, 0, size, size);

  const stamps = replayEventsToStamps(
    options.events,
    options.seed,
    size,
    inkColor,
  );
  for (const stamp of stamps) {
    const outerRadius = stamp.radius + stamp.feather * 0.5;
    if (stamp.feather >= 0.5 && outerRadius > stamp.radius) {
      const innerRadius = Math.max(0, stamp.radius - stamp.feather * 0.5);
      const grad = ctx.createRadialGradient(
        stamp.x,
        stamp.y,
        innerRadius,
        stamp.x,
        stamp.y,
        outerRadius,
      );
      grad.addColorStop(0, stamp.color);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(stamp.x, stamp.y, outerRadius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = stamp.color;
      ctx.beginPath();
      ctx.arc(stamp.x, stamp.y, stamp.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const margin = Math.round(size * 0.04);
  const fontSize = Math.round(size * 0.022);
  ctx.fillStyle = inkColor;
  ctx.font = `${fontSize}px ${headingFont}`;
  ctx.textBaseline = 'bottom';

  if (options.raagLabel) {
    ctx.textAlign = 'left';
    ctx.fillText(options.raagLabel, margin, size - margin);
  }
  if (options.signature?.trim()) {
    ctx.textAlign = 'right';
    ctx.fillText(options.signature.trim(), size - margin, size - margin);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('PNG export failed.'));
      }
    }, 'image/png');
  });
}
