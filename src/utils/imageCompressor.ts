const MAX_PORTRAIT_DATA_URL_CHARS = 480_000;

/**
 * Compresses and square-crops an uploaded image file to 480x480 JPEG
 * guaranteed to stay under 500KB so it persists cleanly in Firestore documents.
 */
export async function compressPortraitFile(
  file: File,
  targetSize = 480,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ'));
      img.onload = () => {
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;

        const encodeAt = (size: number, q: number): string => {
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            throw new Error('Không thể khởi tạo bộ xử lý ảnh');
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          return canvas.toDataURL('image/jpeg', q);
        };

        try {
          let result = encodeAt(targetSize, quality);
          if (result.length > 140_000) {
            result = encodeAt(targetSize, 0.68);
          }
          if (result.length > MAX_PORTRAIT_DATA_URL_CHARS) {
            result = encodeAt(360, 0.62);
          }
          if (result.length > MAX_PORTRAIT_DATA_URL_CHARS) {
            result = encodeAt(280, 0.55);
          }
          if (result.length > MAX_PORTRAIT_DATA_URL_CHARS) {
            reject(new Error('Ảnh quá lớn, vui lòng chọn ảnh nhẹ hơn dưới 500KB.'));
            return;
          }
          resolve(result);
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Lỗi nén ảnh'));
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

const MAX_ALUMNI_MEMORY_DATA_URL_CHARS = 70_000;

/**
 * Compresses an uploaded alumni memory photo preserving original aspect ratio
 * and staying under ~70KB so up to 12 photos fit comfortably in a single Firestore document.
 */
export async function compressAlumniMemoryPhotoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ'));
      img.onload = () => {
        const encodeScaled = (maxEdge: number, q: number): string => {
          const longest = Math.max(img.width, img.height, 1);
          const scale = Math.min(1, maxEdge / longest);
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            throw new Error('Không thể khởi tạo bộ xử lý ảnh');
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);
          return canvas.toDataURL('image/jpeg', q);
        };

        try {
          const attempts: Array<[number, number]> = [
            [720, 0.72],
            [640, 0.66],
            [560, 0.6],
            [480, 0.54],
            [400, 0.48],
          ];
          let result = '';
          for (const [edge, q] of attempts) {
            result = encodeScaled(edge, q);
            if (result.length <= MAX_ALUMNI_MEMORY_DATA_URL_CHARS) {
              resolve(result);
              return;
            }
          }
          reject(new Error('Ảnh quá lớn, vui lòng chọn ảnh nhẹ hơn.'));
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Lỗi nén ảnh'));
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
