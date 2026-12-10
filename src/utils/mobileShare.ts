import { triggerBlobDownload } from './posterExporter';

export const WRAPPED_IMAGE_FILENAME = 'Unicorn Wrapped 2026.jpg';

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function createSlidePngFilename(
  _memberId?: string,
  _slideIndex?: number
): string {
  return WRAPPED_IMAGE_FILENAME;
}

export function createPngShareFile(
  blob: Blob,
  filename = WRAPPED_IMAGE_FILENAME
): File {
  return new File([blob], filename, { type: blob.type || 'image/jpeg' });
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

export function getMemberShareUrl(
  memberId: string,
  kind: 'member' | 'alumni' = 'member'
): string {
  if (typeof window === 'undefined') return '';
  const param = kind === 'alumni' ? 'alumni' : 'member';
  return `${window.location.origin}/?${param}=${encodeURIComponent(memberId)}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback (e.g. post-await iOS Safari)
  }

  try {
    const input = document.createElement('textarea');
    input.value = text;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    input.style.pointerEvents = 'none';
    document.body.appendChild(input);
    input.select();
    input.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(input);
    return ok;
  } catch {
    return false;
  }
}

export async function copyMemberShareUrl(
  memberId: string,
  kind: 'member' | 'alumni' = 'member'
): Promise<boolean> {
  return copyTextToClipboard(getMemberShareUrl(memberId, kind));
}

export type ShareImageResult = 'shared' | 'cancelled' | 'fallback-downloaded';

/**
 * Used by the "Chia sẻ" / "Đăng lên Story / Mạng xã hội" action to open native share sheet.
 */
export async function shareOrDownloadImageBlob(
  blob: Blob,
  filename = WRAPPED_IMAGE_FILENAME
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
    }
  }

  triggerBlobDownload(blob, filename);
  return 'fallback-downloaded';
}

export type SaveImageOutcome =
  | { status: 'ios-shared'; toastMessage: string }
  | { status: 'downloaded'; toastMessage: string }
  | { status: 'ios-fallback-downloaded'; toastMessage: string }
  | { status: 'cancelled' };

/**
 * Dedicated "Lưu ảnh" action:
 * - On iOS: opens navigator.share({ files: [file] }) so user taps "Lưu hình ảnh" -> Photos,
 *   copies link, and shows "Đã lưu ảnh và sao chép đường dẫn".
 * - On Android & PC/Laptop: downloads directly via <a download> without opening Share Sheet,
 *   copies page link to clipboard, and shows "Đã tải xuống và đã sao chép đường dẫn".
 */
export async function saveImageToDevice(
  blob: Blob,
  memberId: string,
  filename = WRAPPED_IMAGE_FILENAME,
  shareKind: 'member' | 'alumni' = 'member'
): Promise<SaveImageOutcome> {
  if (isIosDevice()) {
    const file = createPngShareFile(blob, filename);
    if (canShareImageFile(file)) {
      try {
        await navigator.share({
          files: [file],
          title: 'Unicorn Wrapped 2026',
        });
        await copyMemberShareUrl(memberId, shareKind);
        return {
          status: 'ios-shared',
          toastMessage: 'Đã lưu ảnh và sao chép đường dẫn',
        };
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return { status: 'cancelled' };
        }
      }
    }
    triggerBlobDownload(blob, filename);
    await copyMemberShareUrl(memberId, shareKind);
    return {
      status: 'ios-fallback-downloaded',
      toastMessage: 'Đã lưu ảnh và sao chép đường dẫn',
    };
  }

  triggerBlobDownload(blob, filename);
  await copyMemberShareUrl(memberId, shareKind);
  return {
    status: 'downloaded',
    toastMessage: 'Đã tải xuống và đã sao chép đường dẫn',
  };
}
