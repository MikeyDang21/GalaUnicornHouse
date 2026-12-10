import { MemberProfile } from '../types';
import { UNICORN_LOGO_URL } from '../components/UnicornMark';
import { drawLiveThermalBackdrop } from '../components/ThermalShaderCanvas';
import { STARDUST_PARTICLES } from '../components/StardustOverlay';
import { formatMemberNumber, getMemberMinutes } from '../data/members';
import { getAllParticipatedProjects } from './unicornScoring';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines?: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  if (maxLines && lines.length > maxLines) {
    const kept = lines.slice(0, maxLines - 1);
    kept.push(lines.slice(maxLines - 1).join(' '));
    return kept;
  }
  return lines;
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
            return;
          }
          reject(new Error('Không thể tạo file ảnh JPEG'));
        },
        'image/jpeg',
        0.94
      );
      return;
    }
    try {
      const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
      const [, base64] = dataUrl.split(',');
      const bin = atob(base64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      resolve(new Blob([arr], { type: 'image/jpeg' }));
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

export function applyFilmGrainToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  alpha = 22
): void {
  const tileSize = 256;
  const scaleFactor = Math.max(1.8, width / 520);

  // 1. High-contrast monochrome CRT static / analog TV snow tile
  const grainCanvas = document.createElement('canvas');
  grainCanvas.width = tileSize;
  grainCanvas.height = tileSize;
  const gctx = grainCanvas.getContext('2d');
  if (!gctx) return;

  const imgData = gctx.createImageData(tileSize, tileSize);
  const overlayAlpha = Math.min(72, Math.max(44, Math.round(alpha * 2.25)));
  for (let i = 0; i < imgData.data.length; i += 4) {
    const base = Math.random();
    const n =
      base > 0.72
        ? 222 + Math.random() * 33
        : base < 0.28
          ? Math.random() * 42
          : 102 + Math.random() * 52;
    imgData.data[i] = n;
    imgData.data[i + 1] = n;
    imgData.data[i + 2] = n;
    imgData.data[i + 3] = overlayAlpha;
  }
  gctx.putImageData(imgData, 0, 0);

  // 2. Fine silver-white TV static dust specks so dark charcoal (#141414) areas also show authentic dust
  const dustCanvas = document.createElement('canvas');
  dustCanvas.width = tileSize;
  dustCanvas.height = tileSize;
  const dctx = dustCanvas.getContext('2d');
  if (dctx) {
    const dustData = dctx.createImageData(tileSize, tileSize);
    for (let i = 0; i < dustData.data.length; i += 4) {
      const r = Math.random();
      if (r > 0.82) {
        const lum = r > 0.965 ? 255 : 205 + Math.random() * 50;
        const dustAlpha = r > 0.975 ? 36 : 16 + Math.random() * 14;
        dustData.data[i] = lum;
        dustData.data[i + 1] = lum;
        dustData.data[i + 2] = lum;
        dustData.data[i + 3] = dustAlpha;
      }
    }
    dctx.putImageData(dustData, 0, 0);
  }

  // 3. Faint horizontal CRT scanline tile (6px cycle at 1080x1920)
  const scanCanvas = document.createElement('canvas');
  scanCanvas.width = 4;
  scanCanvas.height = 6;
  const sctx = scanCanvas.getContext('2d');
  if (sctx) {
    sctx.fillStyle = 'rgba(255, 255, 255, 0.032)';
    sctx.fillRect(0, 0, 4, 2);
    sctx.fillStyle = 'rgba(0, 0, 0, 0.048)';
    sctx.fillRect(0, 3, 4, 2);
  }

  const grainPattern = ctx.createPattern(grainCanvas, 'repeat');
  if (grainPattern) {
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.scale(scaleFactor, scaleFactor);
    ctx.fillStyle = grainPattern;
    ctx.fillRect(0, 0, Math.ceil(width / scaleFactor), Math.ceil(height / scaleFactor));
    ctx.restore();
  }

  if (dctx) {
    const dustPattern = ctx.createPattern(dustCanvas, 'repeat');
    if (dustPattern) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.scale(scaleFactor, scaleFactor);
      ctx.fillStyle = dustPattern;
      ctx.fillRect(0, 0, Math.ceil(width / scaleFactor), Math.ceil(height / scaleFactor));
      ctx.restore();
    }
  }

  if (sctx) {
    const scanPattern = ctx.createPattern(scanCanvas, 'repeat');
    if (scanPattern) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = scanPattern;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }
}

export function drawGlobalStardustOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  ctx.save();
  for (const p of STARDUST_PARTICLES) {
    const px = (p.x / 100) * width;
    const py = (p.y / 100) * height;
    const radius = p.size * 1.15;
    const alpha = Math.min(0.88, Math.max(0.25, (p.opLow + p.opHigh) * 0.56));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    if (p.size >= 2.5) {
      ctx.shadowColor = p.color;
      ctx.shadowBlur = radius * 3.2;
    } else {
      ctx.shadowBlur = 0;
    }
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Renders a crisp 1080x1920 9:16 Unicorn Wrapped 2026 Recap Poster PNG Blob
 * using the live undulating ThermalShaderCanvas backdrop + balanced two-column coral-pink layout.
 */
export async function exportRecapPosterBlob(member: MemberProfile): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue with available fonts
    }
  }

  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // 1. Live ThermalShaderCanvas backdrop ('poster' variant)
  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, W, H);
  drawLiveThermalBackdrop(ctx, 'poster', W, H);

  // Soft centered matte charcoal cushion behind two-column summary & gentle bottom footer fade so corner waves stay vibrant
  const centerCushion = ctx.createRadialGradient(W / 2, 1180, 140, W / 2, 1180, 720);
  centerCushion.addColorStop(0, 'rgba(20, 20, 20, 0.84)');
  centerCushion.addColorStop(0.62, 'rgba(20, 20, 20, 0.42)');
  centerCushion.addColorStop(1, 'rgba(20, 20, 20, 0)');
  ctx.fillStyle = centerCushion;
  ctx.fillRect(0, 560, W, H - 560);

  const footerScrim = ctx.createLinearGradient(0, 1620, 0, H);
  footerScrim.addColorStop(0, 'rgba(20, 20, 20, 0)');
  footerScrim.addColorStop(1, 'rgba(20, 20, 20, 0.56)');
  ctx.fillStyle = footerScrim;
  ctx.fillRect(0, 1620, W, H - 1620);

  // Drifting stardust particles in front of thermal corner waves
  drawGlobalStardustOnCanvas(ctx, W, H);

  // 2. Crisp Circular Portrait centered in upper half
  const pSize = 560;
  const px = (W - pSize) / 2;
  const py = 112;
  const pRadius = pSize / 2;
  const pcx = px + pRadius;
  const pcy = py + pRadius;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.68)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 20;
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

    ctx.fillStyle = 'rgba(20,20,24,0.88)';
    ctx.beginPath();
    ctx.arc(px + pSize / 2, py + pSize * 0.4, 96, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(px + pSize / 2, py + pSize * 0.96, 178, 146, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    const initials = member.name
      .split(' ')
      .filter(Boolean)
      .slice(-2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');
    ctx.fillStyle = c3;
    ctx.font = '800 84px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, px + pSize / 2, py + pSize * 0.41);
  }
  ctx.restore();

  // Sharp circular portrait border
  ctx.save();
  ctx.beginPath();
  ctx.arc(pcx, pcy, pRadius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.34)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // 3. Centered Member Name & Unicorn Title under portrait
  const coral = '#FCA5A5';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#FFFFFF';
  let nameFontSize = 54;
  ctx.font = `800 ${nameFontSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  while (nameFontSize > 38 && ctx.measureText(member.name).width > 900) {
    nameFontSize -= 2;
    ctx.font = `800 ${nameFontSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  }
  ctx.fillText(member.name, W / 2, 756);

  ctx.fillStyle = coral;
  ctx.font = '600 28px "Be Vietnam Pro", sans-serif';
  const roleLine = `${member.role} · ${member.department}`;
  const roleLines = wrapLines(ctx, roleLine, 900, 2);
  roleLines.forEach((line, idx) => {
    ctx.fillText(line, W / 2, 804 + idx * 36);
  });

  // 4. Balanced Two-Column Coral-Pink Editorial Summary
  const colLeftX = 88;
  const colRightX = 568;
  const colW = 424;
  const gridTopY = roleLines.length > 1 ? 928 : 906;

  // Left Column: Top Dự Án 1-5
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(252, 165, 165, 0.85)';
  ctx.font = '700 26px "Be Vietnam Pro", sans-serif';
  ctx.fillText('Top Dự Án 1–5', colLeftX, gridTopY);

  const allParticipatedProjects = getAllParticipatedProjects(member);
  const projects = allParticipatedProjects.slice(0, 5);
  let projCursorY = gridTopY + 62;
  projects.forEach((p, i) => {
    ctx.font = '800 29px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
    ctx.fillStyle = 'rgba(252, 165, 165, 0.80)';
    ctx.fillText(`${i + 1}`, colLeftX, projCursorY);

    ctx.fillStyle = '#FFFFFF';
    const pLines = wrapLines(ctx, p.name, colW - 44, 2);
    pLines.forEach((line, li) => {
      ctx.fillText(line, colLeftX + 40, projCursorY + li * 36);
    });
    projCursorY += pLines.length > 1 ? 86 : 64;
  });

  // Right Column: Tính Cách Nổi Bật
  ctx.fillStyle = 'rgba(252, 165, 165, 0.85)';
  ctx.font = '700 26px "Be Vietnam Pro", sans-serif';
  ctx.fillText('Tính Cách Nổi Bật', colRightX, gridTopY);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 38px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  const archLines = wrapLines(ctx, member.personality.archetype, colW, 2);
  archLines.forEach((line, idx) => {
    ctx.fillText(line, colRightX, gridTopY + 62 + idx * 46);
  });

  const tagStartY = gridTopY + 62 + archLines.length * 46 + 18;
  ctx.fillStyle = 'rgba(252, 165, 165, 0.85)';
  ctx.font = '500 25px "Be Vietnam Pro", sans-serif';
  const tagLines = wrapLines(ctx, member.personality.tagline, colW, 3);
  tagLines.forEach((line, idx) => {
    ctx.fillText(line, colRightX, tagStartY + idx * 35);
  });

  // Right Column Trait Divider & Metric (no numeric score)
  const scoreTopY = Math.max(tagStartY + tagLines.length * 35 + 34, gridTopY + 296);
  ctx.strokeStyle = 'rgba(252, 165, 165, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(colRightX, scoreTopY);
  ctx.lineTo(colRightX + colW, scoreTopY);
  ctx.stroke();

  ctx.fillStyle = 'rgba(252, 165, 165, 0.80)';
  ctx.font = '700 22px "Be Vietnam Pro", sans-serif';
  ctx.fillText('PHẨM CHẤT', colRightX, scoreTopY + 46);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFFFFF';
  let badgeSize = 28;
  ctx.font = `800 ${badgeSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  const badgeVal = member.personality.badgeText.toUpperCase();
  while (badgeSize > 20 && ctx.measureText(badgeVal).width > colW - 155) {
    badgeSize -= 2;
    ctx.font = `800 ${badgeSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  }
  ctx.fillText(badgeVal, colRightX + colW, scoreTopY + 46);
  ctx.textAlign = 'left';

  // 5. Symmetrical Bottom KPI Row (Days Together & Participated Activities Count)
  const kpiTopY = 1456;
  ctx.strokeStyle = 'rgba(252, 165, 165, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(colLeftX, kpiTopY);
  ctx.lineTo(W - colLeftX, kpiTopY);
  ctx.stroke();

  ctx.fillStyle = 'rgba(252, 165, 165, 0.85)';
  ctx.font = '600 26px "Be Vietnam Pro", sans-serif';
  ctx.fillText('Thời Gian Đồng Hành', colLeftX, kpiTopY + 56);
  ctx.fillText('Hoạt Động Tham Gia', colRightX, kpiTopY + 56);

  const formattedMinutes = formatMemberNumber(getMemberMinutes(member));
  const minNumText = `~ ${formattedMinutes} `;
  let minSize = 54;
  ctx.font = `800 ${minSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  let unitSize = 34;
  while (minSize > 34) {
    ctx.font = `800 ${minSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
    const numW = ctx.measureText(minNumText).width;
    ctx.font = `700 ${unitSize}px "Be Vietnam Pro", sans-serif`;
    const unitW = ctx.measureText('phút').width;
    if (numW + unitW <= colW - 8) break;
    minSize -= 2;
    unitSize = Math.max(24, Math.round(minSize * 0.62));
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${minSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  ctx.fillText(minNumText, colLeftX, kpiTopY + 138);
  const minW = ctx.measureText(minNumText).width;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.font = `700 ${unitSize}px "Be Vietnam Pro", sans-serif`;
  ctx.fillText('phút', colLeftX + minW, kpiTopY + 138);

  const activityCountText = `${allParticipatedProjects.length} `;
  ctx.font = '800 68px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = coral;
  ctx.fillText(activityCountText, colRightX, kpiTopY + 138);
  const actW = ctx.measureText(activityCountText).width;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.font = '700 36px "Be Vietnam Pro", sans-serif';
  ctx.fillText('sự kiện', colRightX + actW, kpiTopY + 138);

  // 6. Footer Strip with >= 56px bottom padding for airy UNICORN.COM/WRAPPED sign-off
  const footerDividerY = 1696;
  ctx.strokeStyle = 'rgba(252, 165, 165, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(colLeftX, footerDividerY);
  ctx.lineTo(W - colLeftX, footerDividerY);
  ctx.stroke();

  const bottomPadding = 64; // > 56px breathing room from bottom edge
  const logoR = 46;
  const logoCx = colLeftX + logoR;
  const logoCy = H - bottomPadding - logoR; // 1810

  ctx.save();
  ctx.beginPath();
  ctx.arc(logoCx, logoCy, logoR, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  try {
    const logoImg = await loadImage(UNICORN_LOGO_URL);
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
  ctx.strokeStyle = 'rgba(252, 165, 165, 0.45)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = coral;
  ctx.font = '800 29px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillText('UNICORN.COM/WRAPPED', logoCx + logoR + 24, logoCy);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(252, 165, 165, 0.85)';
  ctx.font = '700 24px "Be Vietnam Pro", sans-serif';
  ctx.fillText('2026 WRAPPED', W - colLeftX, logoCy);

  // Full-frame vintage TV static dust & CRT scanline overlay across entire exported poster
  applyFilmGrainToCanvas(ctx, W, H, 22);

  return canvasToBlob(canvas);
}

export async function exportRecapPosterPng(member: MemberProfile): Promise<void> {
  const blob = await exportRecapPosterBlob(member);
  triggerBlobDownload(blob, 'Unicorn Wrapped 2026.jpg');
}
