import { MemberProfile } from '../types';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        reject(new Error('Không thể tạo file PNG'));
      }, 'image/png');
      return;
    }
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const [, base64] = dataUrl.split(',');
      const bin = atob(base64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      resolve(new Blob([arr], { type: 'image/png' }));
    } catch (err) {
      reject(err);
    }
  });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Renders a crisp 1080x1920 9:16 Unicorn Wrapped 2026 Recap Poster PNG Blob
 * matching the Spotify Wrapped 2026 two-column coral-pink & thermal wave layout.
 */
export async function exportRecapPosterBlob(member: MemberProfile): Promise<Blob> {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // 1. Matte charcoal base
  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, W, H);

  // 2. Swirling topographic thermal waves across top half (0..980px)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, 1020);
  ctx.clip();

  const drawThermalRing = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    rot: number
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, rx * 0.05, 0, 0, rx);
    g.addColorStop(0.0, 'rgba(224, 242, 254, 0.96)'); // #E0F2FE ice core
    g.addColorStop(0.22, 'rgba(59, 130, 246, 0.92)'); // #3B82F6 cobalt
    g.addColorStop(0.42, 'rgba(101, 163, 13, 0.88)'); // #65A30D moss/lime
    g.addColorStop(0.60, 'rgba(251, 191, 36, 0.85)'); // #FBBF24 amber
    g.addColorStop(0.78, 'rgba(248, 113, 113, 0.78)'); // #F87171 coral red
    g.addColorStop(1.0, 'rgba(20, 20, 20, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  ctx.filter = 'blur(26px)';
  drawThermalRing(180, 140, 480, 320, -0.35);
  drawThermalRing(940, 210, 520, 380, 0.42);
  drawThermalRing(520, 520, 560, 360, -0.18);
  drawThermalRing(160, 740, 400, 260, 0.3);
  drawThermalRing(890, 720, 420, 280, -0.38);
  ctx.filter = 'none';

  // Soft fade into bottom charcoal
  const fadeGrad = ctx.createLinearGradient(0, 720, 0, 1020);
  fadeGrad.addColorStop(0, 'rgba(20, 20, 20, 0)');
  fadeGrad.addColorStop(1, 'rgba(20, 20, 20, 1)');
  ctx.fillStyle = fadeGrad;
  ctx.fillRect(0, 720, W, 300);
  ctx.restore();

  // 3. Large circular portrait centered in top half
  const pSize = 680;
  const px = (W - pSize) / 2;
  const py = 126;
  const pRadius = pSize / 2;
  const pcx = px + pRadius;
  const pcy = py + pRadius;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 48;
  ctx.shadowOffsetY = 22;
  ctx.beginPath();
  ctx.arc(pcx, pcy, pRadius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = '#1d1d20';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(pcx, pcy, pRadius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (member.portraitUrl) {
    try {
      const img = await loadImage(member.portraitUrl);
      const minSide = Math.min(img.width, img.height);
      const cropSide = minSide * 0.92;
      const sx = (img.width - cropSide) / 2;
      const sy = (img.height - cropSide) / 2;
      ctx.drawImage(img, sx, sy, cropSide, cropSide, px, py, pSize, pSize);
    } catch {
      // fallback gradient
      const [c1, c2] = member.avatarPalette;
      const fg = ctx.createLinearGradient(px, py, px + pSize, py + pSize);
      fg.addColorStop(0, c1);
      fg.addColorStop(1, c2);
      ctx.fillStyle = fg;
      ctx.fillRect(px, py, pSize, pSize);
    }
  } else {
    const [c1, c2, c3] = member.avatarPalette;
    const fg = ctx.createLinearGradient(px, py, px + pSize, py + pSize);
    fg.addColorStop(0, c1);
    fg.addColorStop(0.55, c2);
    fg.addColorStop(1, '#141418');
    ctx.fillStyle = fg;
    ctx.fillRect(px, py, pSize, pSize);

    // Stylized silhouette
    ctx.fillStyle = 'rgba(20,20,24,0.88)';
    ctx.beginPath();
    ctx.arc(px + pSize / 2, py + pSize * 0.4, 112, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(px + pSize / 2, py + pSize * 0.96, 210, 175, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    const initials = member.name
      .split(' ')
      .filter(Boolean)
      .slice(-2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');
    ctx.fillStyle = c3;
    ctx.font = '800 96px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, px + pSize / 2, py + pSize * 0.41);
  }
  ctx.restore();

  // Subtle circular portrait border
  ctx.save();
  ctx.beginPath();
  ctx.arc(pcx, pcy, pRadius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.26)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // Member name & role caption directly under portrait
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const coral = '#FCA5A5';
  const colLeftX = 88;
  const colRightX = 568;

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(member.name, colLeftX, 918);

  ctx.fillStyle = coral;
  ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${member.role} · ${member.department}`, colLeftX, 962);

  // 4. Two-Column Coral-Pink Editorial Summary
  // Left Column: Top Dự Án 1-5
  ctx.fillStyle = coral;
  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Top Dự Án 2026', colLeftX, 1054);

  const projects = member.projects.slice(0, 5);
  projects.forEach((p, i) => {
    const rowY = 1120 + i * 64;
    ctx.font = '800 34px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = coral;
    ctx.fillText(`${i + 1}`, colLeftX, rowY);

    let title = p.name;
    while (ctx.measureText(title).width > 395 && title.length > 4) {
      title = title.slice(0, -2) + '…';
    }
    ctx.fillText(title, colLeftX + 40, rowY);
  });

  // Right Column: Tính Cách & Chỉ Số
  ctx.fillStyle = coral;
  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Tính Cách & Chỉ Số', colRightX, 1054);

  ctx.font = '800 38px "Plus Jakarta Sans", sans-serif';
  const archLines = wrapLines(ctx, member.personality.archetype, 430, 2);
  archLines.forEach((line, idx) => {
    ctx.fillText(line, colRightX, 1122 + idx * 46);
  });

  ctx.fillStyle = 'rgba(252, 165, 165, 0.85)';
  ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
  const tagLines = wrapLines(ctx, member.personality.tagline, 430, 3);
  tagLines.forEach((line, idx) => {
    ctx.fillText(line, colRightX, 1234 + idx * 34);
  });

  ctx.fillStyle = coral;
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(member.personality.energyScoreLabel, colRightX, 1372);
  ctx.font = '800 40px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(member.personality.energyScoreValue, colRightX, 1422);

  // Bottom KPI row
  ctx.fillStyle = coral;
  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Số Ngày Đồng Hành', colLeftX, 1545);
  ctx.font = '800 72px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${member.daysTogether}`, colLeftX, 1626);

  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Thứ Hạng Unicorn', colRightX, 1545);
  ctx.font = '800 72px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`#${member.rank} / 50`, colRightX, 1626);

  // 5. Footer Strip (Official Unicorn House Logo in circular badge)
  const logoR = 54;
  const logoCx = colLeftX + logoR;
  const logoCy = 1786;

  ctx.save();
  ctx.beginPath();
  ctx.arc(logoCx, logoCy, logoR, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  try {
    const logoImg = await loadImage(
      '/assets/aistudio/711494352_122204336030434770_2616818264055959984_n__1__b0c414c0.jpg'
    );
    const cropSize = Math.min(logoImg.width, logoImg.height) / 1.38;
    const cropX = (logoImg.width - cropSize) / 2;
    const cropY = (logoImg.height - cropSize) / 2;
    ctx.drawImage(
      logoImg,
      cropX,
      cropY,
      cropSize,
      cropSize,
      logoCx - logoR,
      logoCy - logoR,
      logoR * 2,
      logoR * 2
    );
  } catch {
    ctx.fillStyle = '#120b18';
    ctx.fillRect(logoCx - logoR, logoCy - logoR, logoR * 2, logoR * 2);
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(logoCx, logoCy, logoR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'right';
  ctx.fillStyle = coral;
  ctx.font = '800 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('UNICORN.COM/WRAPPED', W - 88, 1796);

  // 6. Analog monochrome film grain across whole poster
  const grainCanvas = document.createElement('canvas');
  grainCanvas.width = 256;
  grainCanvas.height = 256;
  const gctx = grainCanvas.getContext('2d');
  if (gctx) {
    const imgData = gctx.createImageData(256, 256);
    for (let i = 0; i < imgData.data.length; i += 4) {
      const n = ((Math.random() + Math.random()) * 0.5) * 255;
      imgData.data[i] = n;
      imgData.data[i + 1] = n;
      imgData.data[i + 2] = n;
      imgData.data[i + 3] = 28; // ~0.11 opacity
    }
    gctx.putImageData(imgData, 0, 0);
    const pattern = ctx.createPattern(grainCanvas, 'repeat');
    if (pattern) {
      ctx.save();
      ctx.globalCompositeOperation = 'overlay';
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  return canvasToBlob(canvas);
}

export async function exportRecapPosterPng(member: MemberProfile): Promise<void> {
  const blob = await exportRecapPosterBlob(member);
  triggerBlobDownload(blob, `unicorn-wrapped-2026-${member.id}.png`);
}
