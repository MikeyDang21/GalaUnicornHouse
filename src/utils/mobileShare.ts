import { triggerBlobDownload } from './posterExporter';

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function createSlidePngFilename(memberId: string, slideIndex: number): string {
  const suffix = slideIndex === 5 ? '' : `-slide-${slideIndex + 1}`;
  return `unicorn-wrapped-2026-${memberId}${suffix}.png`;
}

export function createPngShareFile(
  blob: Blob,
  filename = 'unicorn-wrapped-2026.png'
): File {
  return new File([blob], filename, { type: 'image/png' });
}

export function canShareImageFile(file: File): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean;
  };
  if (typeof nav.share !== 'function' || typeof nav.canShare !== 'function') {
    return false;
  }
  try {
    return nav.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export type ShareImageResult = 'shared' | 'cancelled' | 'fallback-downloaded';

export async function shareOrDownloadImageBlob(
  blob: Blob,
  filename = 'unicorn-wrapped-2026.png'
): Promise<ShareImageResult> {
  const file = createPngShareFile(blob, filename);

  if (canShareImageFile(file)) {
    try {
      await navigator.share({
        files: [file],
        title: 'Unicorn Wrapped 2026',
      });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to download fallback if native share fails (e.g. NotAllowedError)
    }
  }

  triggerBlobDownload(blob, filename);
  return 'fallback-downloaded';
}
