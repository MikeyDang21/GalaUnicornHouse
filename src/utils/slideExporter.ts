import { AlumniProfile, MemberProfile } from '../types';
import { UNICORN_LOGO_URL } from '../components/UnicornMark';
import { drawLiveThermalBackdrop } from '../components/ThermalShaderCanvas';
import { MOMENT_GALLERY_PHOTOS } from '../data/moments';
import { formatMemberNumber, getMemberMinutes } from '../data/members';
import {
  formatAlumniNumber,
  getAlumniDisplayName,
  getAlumniHonorGratitude,
  getEffectiveAlumniGalleryPhotos,
  isFounderAlumni,
} from '../data/alumni';
import {
  getAllParticipatedProjects,
  getVibrantProjectTileColors,
  isSuongLeader,
  stripScoreImpact,
} from './unicornScoring';
import {
  applyFilmGrainToCanvas,
  canvasToBlob,
  drawGlobalStardustOnCanvas,
  exportRecapPosterBlob,
  triggerBlobDownload,
} from './posterExporter';
import {
  PRISM_BG_STARS,
  PRISM_FG_CARD_STARS,
  PRISM_FG_LIST_STARS,
  PrismStarSpec,
} from '../components/PrismSparklesLayer';

const W = 1080;
const H = 1920;

export interface SlideExportOptions {
  slide3Flipped?: boolean;
  slide5Flipped?: boolean;
  alumniPhotoIndex?: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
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

function drawAsymmetricCardPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  topLeftRadius: number,
  otherRadius: number
) {
  ctx.beginPath();
  ctx.moveTo(x + topLeftRadius, y);
  ctx.lineTo(x + w - otherRadius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + otherRadius);
  ctx.lineTo(x + w, y + h - otherRadius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - otherRadius, y + h);
  ctx.lineTo(x + otherRadius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - otherRadius);
  ctx.lineTo(x, y + topLeftRadius);
  ctx.quadraticCurveTo(x, y, x + topLeftRadius, y);
  ctx.closePath();
}

/**
 * Word-wraps text cleanly across lines without dropping remaining words.
 */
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

/**
 * Balances wrapped text across up to 2 evenly proportioned lines when single-line width exceeds maxWidth,
 * avoiding single orphan words on the second line.
 */
function balanceWrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (ctx.measureText(clean).width <= maxWidth) return [clean];

  const words = clean.split(/\s+/);
  if (words.length <= 1) return [clean];

  let bestSplit = -1;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(' ');
    const l2 = words.slice(i).join(' ');
    const w1 = ctx.measureText(l1).width;
    const w2 = ctx.measureText(l2).width;
    if (w1 <= maxWidth && w2 <= maxWidth) {
      const diff = Math.abs(w1 - w2);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestSplit = i;
      }
    }
  }
  if (bestSplit > 0) {
    return [words.slice(0, bestSplit).join(' '), words.slice(bestSplit).join(' ')];
  }
  return wrapLines(ctx, clean, maxWidth, 2);
}

function traceSlenderFourPointStar(
  ctx: CanvasRenderingContext2D,
  hw: number,
  hh: number
) {
  // Exact 0..100 x 0..180 concave sharp curve mapped around (0,0):
  // M50 0 C51.2 68, 56 87, 100 90 -> cp1=(0.024*hw, -0.244*hh), cp2=(0.12*hw, -0.033*hh)
  const cNearX = hw * 0.024;
  const cFarX = hw * 0.12;
  const cNearY = hh * 0.033;
  const cFarY = hh * 0.244;

  ctx.beginPath();
  ctx.moveTo(0, -hh);
  ctx.bezierCurveTo(cNearX, -cFarY, cFarX, -cNearY, hw, 0);
  ctx.bezierCurveTo(cFarX, cNearY, cNearX, cFarY, 0, hh);
  ctx.bezierCurveTo(-cNearX, cFarY, -cFarX, cNearY, -hw, 0);
  ctx.bezierCurveTo(-cFarX, -cNearY, -cNearX, -cFarY, 0, -hh);
  ctx.closePath();
}

function drawPrismFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  starWidth: number,
  iridescent: boolean,
  rotateDeg = 0
) {
  const w = starWidth;
  const h = starWidth * 1.8;
  const hw = w / 2;
  const hh = h / 2;

  ctx.save();
  ctx.translate(cx, cy);
  if (rotateDeg) {
    ctx.rotate((rotateDeg * Math.PI) / 180);
  }

  // Saturated 5-Color Outer Rainbow Border
  const rainbowOuter = ctx.createLinearGradient(-hw * 0.88, -hh * 0.92, hw * 0.88, hh * 0.92);
  rainbowOuter.addColorStop(0, '#1D4ED8');
  rainbowOuter.addColorStop(0.24, '#00E5FF');
  rainbowOuter.addColorStop(0.5, '#D9F99D');
  rainbowOuter.addColorStop(0.76, '#FB7185');
  rainbowOuter.addColorStop(1, '#9333EA');

  // Layer 1: Thick Outer Rainbow Border
  ctx.save();
  traceSlenderFourPointStar(ctx, hw, hh);
  ctx.fillStyle = rainbowOuter;
  ctx.fill();
  ctx.strokeStyle = rainbowOuter;
  ctx.lineWidth = Math.max(3.2, starWidth * (iridescent ? 0.088 : 0.068));
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 10;
  ctx.stroke();
  ctx.restore();

  // Razor-thin glossy catchlight along top-left outer rainbow edge
  const cNearX = hw * 0.024;
  const cFarX = hw * 0.12;
  const cNearY = hh * 0.033;
  const cFarY = hh * 0.244;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, -hh);
  ctx.bezierCurveTo(-cNearX, -cFarY, -cFarX, -cNearY, -hw, 0);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = Math.max(1.0, starWidth * 0.024);
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();

  // Layer 2: Tight Second Thick Rainbow Border
  const r2hw = hw * 0.9;
  const r2hh = hh * 0.9;
  const rainbowInner = ctx.createLinearGradient(r2hw * 0.88, -r2hh * 0.88, -r2hw * 0.88, r2hh * 0.88);
  rainbowInner.addColorStop(0, '#9333EA');
  rainbowInner.addColorStop(0.25, '#FB7185');
  rainbowInner.addColorStop(0.5, '#FDE047');
  rainbowInner.addColorStop(0.75, '#06B6D4');
  rainbowInner.addColorStop(1, '#1D4ED8');

  ctx.save();
  traceSlenderFourPointStar(ctx, r2hw, r2hh);
  ctx.fillStyle = rainbowInner;
  ctx.fill();
  ctx.strokeStyle = rainbowInner;
  ctx.lineWidth = Math.max(2.0, starWidth * (iridescent ? 0.052 : 0.04));
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 10;
  ctx.stroke();
  ctx.restore();

  // Layer 3: Prominent Gleaming Glossy White 3D Core (màu trắng nhưng bóng)
  const ihw = hw * 0.81;
  const ihh = hh * 0.81;
  const icNearX = ihw * 0.024;
  const icFarX = ihw * 0.12;
  const icNearY = ihh * 0.033;
  const icFarY = ihh * 0.244;

  traceSlenderFourPointStar(ctx, ihw, ihh);
  const puffBase = ctx.createLinearGradient(-ihw * 0.68, -ihh * 0.8, ihw * 0.76, ihh * 0.8);
  puffBase.addColorStop(0, '#FFFFFF');
  puffBase.addColorStop(0.52, '#FFFFFF');
  puffBase.addColorStop(0.76, '#EEF5FF');
  puffBase.addColorStop(0.92, '#D4E4FA');
  puffBase.addColorStop(1, '#AECBFA');
  ctx.fillStyle = puffBase;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = Math.max(1.0, starWidth * 0.024);
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 8;
  ctx.stroke();

  // Soft 3D Puff Contour & Feathered Glossy Sheen inside star perimeter
  ctx.save();
  traceSlenderFourPointStar(ctx, ihw, ihh);
  ctx.clip();

  ctx.strokeStyle = 'rgba(165, 196, 243, 0.34)';
  ctx.lineWidth = Math.max(2.8, starWidth * 0.085);
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 8;
  ctx.stroke();

  const glossSheen = ctx.createLinearGradient(-ihw * 0.8, -ihh * 0.9, ihw * 0.7, ihh * 0.7);
  glossSheen.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  glossSheen.addColorStop(0.45, 'rgba(255, 255, 255, 0.72)');
  glossSheen.addColorStop(0.72, 'rgba(255, 255, 255, 0)');
  glossSheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glossSheen;
  ctx.fillRect(-ihw, -ihh, ihw * 2, ihh * 2);
  ctx.restore();

  // Crisp glossy top-left specular edge + gentle lower-right ice rim
  ctx.beginPath();
  ctx.moveTo(0, -ihh * 0.99);
  ctx.bezierCurveTo(-icNearX, -icFarY, -icFarX, -icNearY, -ihw * 0.99, 0);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.98)';
  ctx.lineWidth = Math.max(1.2, starWidth * 0.028);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(ihw * 0.99, 0);
  ctx.bezierCurveTo(icFarX, icNearY, icNearX, icFarY, 0, ihh * 0.99);
  ctx.strokeStyle = 'rgba(147, 197, 253, 0.55)';
  ctx.lineWidth = Math.max(0.9, starWidth * 0.02);
  ctx.stroke();

  ctx.restore();
}

function drawPrismSparklesCanvas(
  ctx: CanvasRenderingContext2D,
  stars: PrismStarSpec[],
  bx: number,
  by: number,
  bw: number,
  bh: number,
  iridescent: boolean,
  scale = 2.45
) {
  for (const s of stars) {
    const cx = bx + (s.x / 100) * bw;
    const cy = by + (s.y / 100) * bh;
    drawPrismFourPointStar(ctx, cx, cy, s.width * scale, iridescent, s.rotate);
  }
}

function drawCardStardust(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  count = 64
) {
  ctx.save();
  for (let i = 0; i < count; i++) {
    const sx = ((i * 73 + 17) % 100) / 100;
    const sy = ((i * 41 + 59) % 100) / 100;
    const x = cx + (0.06 + sx * 0.8) * cw;
    const y = cy + (0.22 + sy * 0.74) * ch;
    const r = i % 5 === 0 ? 3.5 : i % 2 === 0 ? 2.4 : 1.5;
    const opacity = 0.25 + (i % 4) * 0.14;
    ctx.fillStyle = `rgba(255,255,255,${opacity})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

async function drawMemberPortrait(
  ctx: CanvasRenderingContext2D,
  member: Pick<MemberProfile, 'id' | 'name' | 'portraitUrl' | 'avatarSeed' | 'avatarPalette'>,
  x: number,
  y: number,
  size: number,
  circular = false,
  cornerRadius = 24
) {
  ctx.save();
  if (circular) {
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
    ctx.closePath();
  } else {
    drawRoundedRect(ctx, x, y, size, size, cornerRadius);
  }
  ctx.clip();

  if (member.portraitUrl) {
    try {
      const img = await loadImage(member.portraitUrl);
      const minSide = Math.min(img.width, img.height);
      const cropSide = minSide;
      const sx = (img.width - cropSide) / 2;
      const sy = Math.round((img.height - cropSide) * (circular ? 0.1 : 0.15));
      ctx.drawImage(img, sx, sy, cropSide, cropSide, x, y, size, size);
      ctx.restore();
      return;
    } catch {
      // fall through to generated portrait
    }
  }

  const [c1, c2, c3] = member.avatarPalette;
  const fg = ctx.createLinearGradient(x, y, x + size, y + size);
  fg.addColorStop(0, c1);
  fg.addColorStop(0.55, c2);
  fg.addColorStop(1, '#141418');
  ctx.fillStyle = fg;
  ctx.fillRect(x, y, size, size);

  ctx.fillStyle = 'rgba(20,20,24,0.88)';
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size * 0.4, size * 0.165, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(
    x + size / 2,
    y + size * 0.96,
    size * 0.31,
    size * 0.255,
    0,
    Math.PI,
    Math.PI * 2
  );
  ctx.fill();

  const initials = member.name
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  ctx.fillStyle = c3 || '#FFFFFF';
  ctx.font = `800 ${Math.round(size * 0.145)}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, x + size / 2, y + size * 0.41);
  ctx.restore();
}

async function drawFullPortraitContain(
  ctx: CanvasRenderingContext2D,
  member: Pick<MemberProfile, 'id' | 'name' | 'portraitUrl' | 'avatarSeed' | 'avatarPalette'>,
  centerX: number,
  topY: number,
  maxW: number,
  maxH: number,
  cornerRadius = 24,
  borderColor: string | 'rainbow' = 'rgba(249,168,212,0.55)'
) {
  const strokePortraitBorder = (rx: number, ry: number, rw: number, rh: number) => {
    ctx.save();
    drawRoundedRect(ctx, rx, ry, rw, rh, cornerRadius);
    if (borderColor === 'rainbow') {
      const grad = ctx.createLinearGradient(rx, ry, rx + rw, ry + rh);
      grad.addColorStop(0, '#FDE047');
      grad.addColorStop(0.28, '#FB7185');
      grad.addColorStop(0.52, '#EC4899');
      grad.addColorStop(0.76, '#8B5CF6');
      grad.addColorStop(1, '#22D3EE');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 8;
    } else {
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 4;
    }
    ctx.stroke();
    ctx.restore();
  };

  if (member.portraitUrl) {
    try {
      const img = await loadImage(member.portraitUrl);
      const scale = Math.min(maxW / img.width, maxH / img.height);
      const dw = Math.round(img.width * scale);
      const dh = Math.round(img.height * scale);
      const dx = Math.round(centerX - dw / 2);
      const dy = Math.round(topY + (maxH - dh) / 2);

      ctx.save();
      ctx.shadowColor =
        borderColor === 'rainbow' ? 'rgba(236, 72, 153, 0.55)' : 'rgba(0,0,0,0.72)';
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 16;
      drawRoundedRect(ctx, dx, dy, dw, dh, cornerRadius);
      ctx.fillStyle = 'rgba(20, 20, 24, 0.55)';
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, dx, dy, dw, dh, cornerRadius);
      ctx.clip();
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();

      strokePortraitBorder(dx, dy, dw, dh);
      return;
    } catch {
      // fall through to generated portrait
    }
  }

  const fallbackSize = Math.min(maxW, maxH);
  const fx = Math.round(centerX - fallbackSize / 2);
  const fy = Math.round(topY + (maxH - fallbackSize) / 2);
  await drawMemberPortrait(ctx, member, fx, fy, fallbackSize, false, cornerRadius);
  strokePortraitBorder(fx, fy, fallbackSize, fallbackSize);
}

async function drawUnicornBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  borderColor = 'rgba(255,255,255,0.35)'
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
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
      cx - radius,
      cy - radius,
      radius * 2,
      radius * 2
    );
  } catch {
    ctx.fillStyle = '#120b18';
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

async function drawBrandFooter(
  ctx: CanvasRenderingContext2D,
  accentColor = '#FCA5A5',
  tag = 'UNICORN WRAPPED 2026'
) {
  // Subtle matte bottom edge fade so footer typography stays crisp without obscuring bottom corner waves
  ctx.save();
  const footerScrim = ctx.createLinearGradient(0, 1700, 0, H);
  footerScrim.addColorStop(0, 'rgba(20, 20, 20, 0)');
  footerScrim.addColorStop(0.55, 'rgba(20, 20, 20, 0.34)');
  footerScrim.addColorStop(1, 'rgba(20, 20, 20, 0.58)');
  ctx.fillStyle = footerScrim;
  ctx.fillRect(0, 1700, W, H - 1700);
  ctx.restore();

  const logoR = 44;
  const logoCx = 88 + logoR;
  const logoCy = 1806;

  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(88, 1730);
  ctx.lineTo(W - 88, 1730);
  ctx.stroke();
  ctx.restore();

  await drawUnicornBadge(ctx, logoCx, logoCy, logoR, 'rgba(255,255,255,0.45)');

  ctx.save();
  ctx.shadowColor = 'rgba(10, 10, 14, 0.85)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFFFFF';
  const textX = logoCx + logoR + 24;
  const maxFooterW = W - 88 - textX;

  let tagSize = 27;
  ctx.font = `800 ${tagSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;

  let footerLines: string[] = [tag];
  if (ctx.measureText(tag).width > maxFooterW) {
    tagSize = 24;
    ctx.font = `800 ${tagSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
    const sepIdx = tag.indexOf(' · ');
    if (sepIdx > 0) {
      const partA = tag.slice(0, sepIdx).trim();
      const partB = tag.slice(sepIdx + 3).trim();
      if (
        ctx.measureText(partA).width <= maxFooterW &&
        ctx.measureText(partB).width <= maxFooterW
      ) {
        footerLines = [partA, partB];
      } else {
        footerLines = wrapLines(ctx, tag, maxFooterW, 2);
      }
    } else {
      footerLines = wrapLines(ctx, tag, maxFooterW, 2);
    }
  }

  if (footerLines.length <= 1) {
    ctx.fillText(footerLines[0] ?? tag, textX, 1802, maxFooterW);
    ctx.fillStyle = accentColor;
    ctx.font = '700 22px "Be Vietnam Pro", sans-serif';
    ctx.fillText('UNICORN.COM/WRAPPED', textX, 1834);
  } else {
    ctx.fillText(footerLines[0], textX, 1784, maxFooterW);
    ctx.fillText(footerLines[1], textX, 1814, maxFooterW);
    ctx.fillStyle = accentColor;
    ctx.font = '700 21px "Be Vietnam Pro", sans-serif';
    ctx.fillText('UNICORN.COM/WRAPPED', textX, 1848);
  }
  ctx.restore();
}

async function renderSlide1Intro(ctx: CanvasRenderingContext2D, member: MemberProfile) {
  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, W, H);
  drawLiveThermalBackdrop(ctx, 'intro', W, H);

  // Centered radial charcoal cushion matching Slide1Intro on screen without covering the Bottom-Right thermal corner
  const scrim = ctx.createRadialGradient(W / 2, 1180, 90, W / 2, 1180, 620);
  scrim.addColorStop(0, 'rgba(20,20,20,0.86)');
  scrim.addColorStop(0.58, 'rgba(20,20,20,0.46)');
  scrim.addColorStop(1, 'rgba(20,20,20,0)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 680, W, H - 680);

  drawGlobalStardustOnCanvas(ctx, W, H);

  // Top Unicorn Wrapped 2026 badge pill
  const pillW = 468;
  const pillH = 64;
  const pillX = (W - pillW) / 2;
  const pillY = 112;
  ctx.save();
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 32);
  ctx.fillStyle = 'rgba(20, 20, 24, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  await drawUnicornBadge(ctx, pillX + 36, pillY + pillH / 2, 22, 'rgba(255,255,255,0.45)');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 24px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillText('UNICORN WRAPPED 2026', pillX + 74, pillY + pillH / 2 + 1);

  // Circular Avatar
  const pSize = 520;
  const px = (W - pSize) / 2;
  const py = 236;
  const pRadius = pSize / 2;
  const pcx = px + pRadius;
  const pcy = py + pRadius;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.72)';
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 22;
  ctx.beginPath();
  ctx.arc(pcx, pcy, pRadius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = '#1d1d20';
  ctx.fill();
  ctx.restore();

  await drawMemberPortrait(ctx, member, px, py, pSize, true);

  ctx.save();
  ctx.beginPath();
  ctx.arc(pcx, pcy, pRadius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.34)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#F9A8D4';
  ctx.font = '700 36px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillText('Khoảnh khắc khởi đầu 2026 của', W / 2, 886);
  ctx.restore();

  let nameSize = 84;
  ctx.font = `800 ${nameSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  while (nameSize > 38 && ctx.measureText(member.name).width > 940) {
    nameSize -= 3;
    ctx.font = `800 ${nameSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  }
  ctx.save();
  const singleLineW = Math.max(240, ctx.measureText(member.name).width);
  const nameGrad = ctx.createLinearGradient(
    W / 2 - singleLineW / 2,
    0,
    W / 2 + singleLineW / 2,
    0
  );
  nameGrad.addColorStop(0, '#FF6EC7');
  nameGrad.addColorStop(0.25, '#FF9ED8');
  nameGrad.addColorStop(0.5, '#FFF0F8');
  nameGrad.addColorStop(0.75, '#FF9ED8');
  nameGrad.addColorStop(1, '#FF6EC7');
  ctx.fillStyle = nameGrad;
  ctx.shadowColor = 'rgba(244, 114, 182, 0.58)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 3;
  ctx.fillText(member.name, W / 2, 998);
  ctx.restore();

  const afterNameY = 998;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#FBCFE8';
  ctx.font = '700 33px "Be Vietnam Pro", sans-serif';
  const roleLines = wrapLines(ctx, `${member.role} · ${member.department}`, 900, 2);
  roleLines.forEach((line, idx) => {
    ctx.fillText(line, W / 2, afterNameY + 68 + idx * 42);
  });

  const headStartY = afterNameY + 68 + roleLines.length * 42 + 60;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 42px "Be Vietnam Pro", sans-serif';
  const headLines = wrapLines(ctx, member.introHeadline, 860, 2);
  headLines.forEach((line, i) => {
    ctx.fillText(line, W / 2, headStartY + i * 56);
  });

  const subStartY = headStartY + headLines.length * 56 + 34;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.font = '500 32px "Be Vietnam Pro", sans-serif';
  const subLines = wrapLines(ctx, member.introSubline, 840, 3);
  subLines.forEach((line, i) => {
    ctx.fillText(line, W / 2, subStartY + i * 46);
  });
  ctx.restore();

  await drawBrandFooter(ctx, '#F9A8D4', `${member.name.toUpperCase()} · KHỞI ĐẦU`);
}

async function renderSlide2Days(ctx: CanvasRenderingContext2D, member: MemberProfile) {
  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, W, H);
  drawLiveThermalBackdrop(ctx, 'days', W, H);

  // Subtle center readability backdrop so lavender typography stays crisp over bright thermal waves
  const centerGlow = ctx.createRadialGradient(W / 2, 880, 60, W / 2, 880, 560);
  centerGlow.addColorStop(0, 'rgba(20, 20, 24, 0.56)');
  centerGlow.addColorStop(0.65, 'rgba(20, 20, 24, 0.24)');
  centerGlow.addColorStop(1, 'rgba(20, 20, 24, 0)');
  ctx.fillStyle = centerGlow;
  ctx.fillRect(0, 280, W, 1200);

  drawGlobalStardustOnCanvas(ctx, W, H);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#A5B4FC';
  ctx.font = '800 44px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillText('Đỉnh nóc kịch trần', W / 2, 668);

  const formattedMinutes = formatMemberNumber(getMemberMinutes(member));
  const minuteText = `${formattedMinutes}`;
  let numFontSize = 188;
  ctx.font = `800 ${numFontSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  while (numFontSize > 104 && ctx.measureText(minuteText).width > 900) {
    numFontSize -= 6;
    ctx.font = `800 ${numFontSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  }

  ctx.save();
  const numGrad = ctx.createLinearGradient(0, 710, 0, 960);
  numGrad.addColorStop(0, '#FFFFFF');
  numGrad.addColorStop(1, '#A5B4FC');
  ctx.shadowColor = 'rgba(165, 180, 252, 0.48)';
  ctx.shadowBlur = 46;
  ctx.fillStyle = numGrad;
  ctx.fillText(minuteText, W / 2, 950);
  ctx.restore();

  ctx.save();
  ctx.font = '800 50px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  const prefixText = 'phút đồng hành cùng ';
  const brandText = 'Unicorn';
  const prefixW = ctx.measureText(prefixText).width;
  const brandW = ctx.measureText(brandText).width;
  const totalW = prefixW + brandW;
  const startX = W / 2 - totalW / 2;
  ctx.textAlign = 'left';
  ctx.shadowColor = 'rgba(165, 180, 252, 0.42)';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#A5B4FC';
  ctx.fillText(prefixText, startX, 1052);
  ctx.shadowColor = 'rgba(244, 114, 182, 0.55)';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#FF79C6';
  ctx.fillText(brandText, startX + prefixW, 1052);
  ctx.restore();

  ctx.fillStyle = 'rgba(165, 180, 252, 0.85)';
  ctx.font = '500 36px "Be Vietnam Pro", sans-serif';
  const subLines = wrapLines(ctx, member.daysSubline, 760, 3);
  subLines.forEach((line, i) => {
    ctx.fillText(line, W / 2, 1170 + i * 52);
  });

  await drawBrandFooter(ctx, '#A5B4FC', `${member.name.toUpperCase()} · ${formattedMinutes} PHÚT`);
}

function drawLeaderCrownBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  const bg = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
  bg.addColorStop(0, '#FEF08A');
  bg.addColorStop(0.5, '#FACC15');
  bg.addColorStop(1, '#F59E0B');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = '#FFFBEB';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Crisp 3-peak crown silhouette inside badge
  const w = radius * 1.05;
  const h = radius * 0.78;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.5, cy + h * 0.42);
  ctx.lineTo(cx - w * 0.56, cy - h * 0.25);
  ctx.lineTo(cx - w * 0.22, cy + h * 0.05);
  ctx.lineTo(cx, cy - h * 0.52);
  ctx.lineTo(cx + w * 0.22, cy + h * 0.05);
  ctx.lineTo(cx + w * 0.56, cy - h * 0.25);
  ctx.lineTo(cx + w * 0.5, cy + h * 0.42);
  ctx.closePath();
  ctx.fillStyle = '#3B0764';
  ctx.fill();
  ctx.restore();
}

function drawLeaderCardFoilOverlay(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  tlRadius: number,
  otherRadius: number
) {
  // Subtle diagonal guilloché foil lines
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.075)';
  ctx.lineWidth = 2;
  for (let offset = -ch; offset < cw + ch; offset += 22) {
    ctx.beginPath();
    ctx.moveTo(cx + offset, cy);
    ctx.lineTo(cx + offset - ch * 0.7, cy + ch);
    ctx.stroke();
  }
  ctx.restore();
}

async function renderSlide3Personality(
  ctx: CanvasRenderingContext2D,
  member: MemberProfile,
  flipped = false
) {
  const isLeader = isSuongLeader(member);
  ctx.fillStyle = '#151422';
  ctx.fillRect(0, 0, W, H);
  drawLiveThermalBackdrop(ctx, 'personality', W, H);
  drawGlobalStardustOnCanvas(ctx, W, H);

  // Slender silver 4-point prism stars around header & thermal corners
  drawPrismSparklesCanvas(ctx, PRISM_BG_STARS, 0, 0, W, H, false, 2.3);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = isLeader ? '#FDE68A' : '#A5B4FC';
  ctx.font = '800 40px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillText(
    isLeader ? 'Thẻ Thủ Lĩnh Nhà Unicorn · 2026' : 'Thẻ tính cách 2026 của bạn',
    W / 2,
    204
  );

  // Centered asymmetric card (no outer blurry box-shadow)
  const cw = 780;
  const ch = 1140;
  const cx = (W - cw) / 2;
  const cy = 276;

  ctx.save();
  drawAsymmetricCardPath(ctx, cx, cy, cw, ch, 190, 32);
  const cardGrad = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
  if (isLeader) {
    cardGrad.addColorStop(0, '#FEF9C3');
    cardGrad.addColorStop(0.16, '#FDE047');
    cardGrad.addColorStop(0.42, '#F9A8D4');
    cardGrad.addColorStop(0.74, '#9333EA');
    cardGrad.addColorStop(1, '#3B0764');
  } else {
    cardGrad.addColorStop(0, '#FDE68A');
    cardGrad.addColorStop(0.24, '#BAE6FD');
    cardGrad.addColorStop(0.56, '#818CF8');
    cardGrad.addColorStop(0.82, '#4F46E5');
    cardGrad.addColorStop(1, '#312E81');
  }
  ctx.fillStyle = cardGrad;
  ctx.fill();
  ctx.clip();

  if (isLeader) {
    drawLeaderCardFoilOverlay(ctx, cx, cy, cw, ch, 190, 32);
  }

  // Contained subtle diagonal metallic sheen inside card frame
  const sheen = ctx.createLinearGradient(cx, cy, cx + cw * 0.85, cy + ch * 0.65);
  sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
  sheen.addColorStop(0.45, 'rgba(255,255,255,0.06)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(cx, cy, cw, ch);

  drawCardStardust(ctx, cx, cy, cw, ch, 64);

  // Right vertical strip
  const stripW = 110;
  ctx.fillStyle = isLeader ? 'rgba(254,249,195,0.42)' : 'rgba(255,255,255,0.26)';
  ctx.fillRect(cx + cw - stripW, cy, stripW, ch);
  ctx.strokeStyle = isLeader ? 'rgba(254,240,138,0.55)' : 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + cw - stripW, cy);
  ctx.lineTo(cx + cw - stripW, cy + ch);
  ctx.stroke();

  await drawUnicornBadge(
    ctx,
    cx + cw - stripW / 2,
    cy + 84,
    40,
    isLeader ? 'rgba(133,77,14,0.48)' : 'rgba(10,10,10,0.35)'
  );

  ctx.save();
  ctx.translate(cx + cw - stripW / 2, cy + ch / 2 + 40);
  ctx.rotate(Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0A0A0A';
  ctx.font = '800 32px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillText(
    flipped
      ? isLeader
        ? 'THỦ LĨNH · EDITION 2026'
        : 'EDITION 2026  ·  UNICORN'
      : isLeader
        ? '2026 WRAPPED   ·   THỦ LĨNH'
        : '2026 WRAPPED  ·  TÍNH CÁCH',
    0,
    0
  );
  ctx.restore();

  const contentX = cx + 60;
  const contentMaxW = cw - stripW - 104;

  if (!flipped) {
    // FRONT FACE
    const pSize = 430;
    const px = cx + 60;
    const py = cy + 68;
    ctx.save();
    ctx.beginPath();
    ctx.arc(px + pSize / 2, py + pSize / 2, pSize / 2 + (isLeader ? 10 : 6), 0, Math.PI * 2);
    if (isLeader) {
      const haloGrad = ctx.createLinearGradient(px, py, px + pSize, py + pSize);
      haloGrad.addColorStop(0, '#FEF9C3');
      haloGrad.addColorStop(0.5, '#FDE047');
      haloGrad.addColorStop(1, '#F472B6');
      ctx.fillStyle = haloGrad;
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
    }
    ctx.fill();
    if (isLeader) {
      ctx.beginPath();
      ctx.arc(px + pSize / 2, py + pSize / 2, pSize / 2 + 20, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.58)';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.restore();
    await drawMemberPortrait(ctx, member, px, py, pSize, true);
    if (isLeader) {
      drawLeaderCrownBadge(ctx, px + pSize / 2, py - 4, 34);
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if (isLeader) {
      ctx.fillStyle = '#FEF08A';
      ctx.font = '800 22px "Be Vietnam Pro", sans-serif';
      ctx.fillText('NGƯỜI ĐỨNG ĐẦU NHÀ UNICORN', contentX, cy + 564);
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 58px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
    const archLines = wrapLines(ctx, member.personality.archetype, contentMaxW, 2);
    archLines.forEach((line, idx) => {
      ctx.fillText(line, contentX, cy + 626 + idx * 68);
    });

    const tagY = cy + 626 + archLines.length * 68 + 18;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '600 28px "Be Vietnam Pro", sans-serif';
    const tagLines = wrapLines(ctx, member.personality.tagline, contentMaxW, 3);
    tagLines.forEach((line, idx) => {
      ctx.fillText(line, contentX, tagY + idx * 38);
    });

    const divY = cy + 910;
    ctx.strokeStyle = isLeader ? 'rgba(254,240,138,0.58)' : 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(contentX, divY);
    ctx.lineTo(contentX + contentMaxW, divY);
    ctx.stroke();

    if (isLeader) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#FEF08A';
      ctx.font = '800 36px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
      ctx.fillText(member.name, contentX, divY + 58);

      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = '600 22px "Be Vietnam Pro", sans-serif';
      ctx.fillText(member.department, contentX, divY + 98);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.font = '700 22px "Be Vietnam Pro", sans-serif';
      ctx.fillText('THÀNH VIÊN', contentX, divY + 52);
      ctx.fillText('PHẨM CHẤT 2026', contentX + 286, divY + 52);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 32px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
      const frontNameLines = wrapLines(ctx, member.name, 264, 2);
      frontNameLines.forEach((line, idx) => {
        ctx.fillText(line, contentX, divY + 104 + idx * 38);
      });

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 30px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
      const badgeLines = wrapLines(ctx, member.personality.badgeText, 276, 2);
      badgeLines.forEach((line, idx) => {
        ctx.fillText(line, contentX + 286, divY + 104 + idx * 36);
      });
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = '600 21px "Be Vietnam Pro", sans-serif';
      ctx.fillText(member.department, contentX + 286, divY + 104 + badgeLines.length * 36 + 8);
    }
  } else {
    // BACK FACE (Hồ sơ năng lực + 3 thanh chỉ số Unicorn + Quote)
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    ctx.fillStyle = isLeader ? 'rgba(66, 32, 6, 0.85)' : 'rgba(30, 27, 75, 0.84)';
    ctx.font = '700 24px "Be Vietnam Pro", sans-serif';
    const headerLines = wrapLines(
      ctx,
      isLeader
        ? `HỒ SƠ THỦ LĨNH · ${member.name.toUpperCase()}`
        : `HỒ SƠ NĂNG LỰC · ${member.name.toUpperCase()}`,
      contentMaxW,
      2
    );
    headerLines.forEach((line, idx) => {
      ctx.fillText(line, contentX, cy + 124 + idx * 34);
    });

    const archStartY = cy + 124 + headerLines.length * 34 + 34;
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 52px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
    const archLines = wrapLines(ctx, member.personality.archetype, contentMaxW, 2);
    archLines.forEach((line, idx) => {
      ctx.fillText(line, contentX, archStartY + idx * 62);
    });

    // Dark frosted glass card with 3 Unicorn traits
    const boxY = archStartY + archLines.length * 62 + 12;
    const boxH = 420;
    ctx.save();
    drawRoundedRect(ctx, contentX, boxY, contentMaxW, boxH, 36);
    ctx.fillStyle = isLeader ? 'rgba(30, 11, 54, 0.68)' : 'rgba(15, 23, 42, 0.64)';
    ctx.fill();
    ctx.strokeStyle = isLeader ? 'rgba(254, 240, 138, 0.4)' : 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    const traits = member.personality.backTraits.slice(0, 3);
    traits.forEach((trait, idx) => {
      const rowY = boxY + 76 + idx * 124;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 30px "Be Vietnam Pro", sans-serif';
      ctx.fillText(trait.label, contentX + 34, rowY);

      // Bar track
      const barX = contentX + 34;
      const barY = rowY + 24;
      const barW = contentMaxW - 68;
      const barH = 18;
      ctx.save();
      drawRoundedRect(ctx, barX, barY, barW, barH, 9);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.fill();

      const fillW = Math.max(barH, (barW * Math.min(100, Math.max(1, trait.score))) / 100);
      drawRoundedRect(ctx, barX, barY, fillW, barH, 9);
      const barGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
      barGrad.addColorStop(0, isLeader ? '#FEF9C3' : '#FDE68A');
      barGrad.addColorStop(0.5, isLeader ? '#F9A8D4' : '#A7F3D0');
      barGrad.addColorStop(1, '#BAE6FD');
      ctx.fillStyle = barGrad;
      ctx.fill();
      ctx.restore();
    });

    // Quote & Role at bottom of card back
    const quoteTopY = cy + 876;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(contentX, quoteTopY);
    ctx.lineTo(contentX + contentMaxW, quoteTopY);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'italic 600 30px "Be Vietnam Pro", sans-serif';
    const quoteLines = wrapLines(ctx, `"${member.personality.quote}"`, contentMaxW, 3);
    quoteLines.forEach((line, idx) => {
      ctx.fillText(line, contentX, quoteTopY + 54 + idx * 42);
    });

    ctx.fillStyle = '#FDE68A';
    ctx.font = '700 26px "Be Vietnam Pro", sans-serif';
    const roleLines = wrapLines(ctx, `${member.role} · ${member.department}`, contentMaxW, 2);
    roleLines.forEach((line, idx) => {
      ctx.fillText(line, contentX, cy + 1048 + idx * 34);
    });
  }

  ctx.restore();

  // Crisp 3px border around card frame
  ctx.save();
  drawAsymmetricCardPath(ctx, cx, cy, cw, ch, 190, 32);
  ctx.strokeStyle = isLeader ? 'rgba(254,240,138,0.78)' : 'rgba(255,255,255,0.38)';
  ctx.lineWidth = isLeader ? 4 : 3;
  ctx.stroke();
  ctx.restore();

  // Foreground iridescent 4-point prism stars overlapping card borders for 3D depth
  drawPrismSparklesCanvas(ctx, PRISM_FG_CARD_STARS, cx, cy, cw, ch, true, 2.45);

  await drawBrandFooter(
    ctx,
    isLeader ? '#FDE68A' : '#A5B4FC',
    `${member.name.toUpperCase()} · ${member.personality.code}`
  );
}

async function renderSlide4Projects(
  ctx: CanvasRenderingContext2D,
  member: MemberProfile
) {
  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, W, H);
  drawLiveThermalBackdrop(ctx, 'projects', W, H);

  // Centered radial contrast cushion behind heading & project list so Top-Right and Bottom-Left waves frame edges cleanly
  const centerVignette = ctx.createRadialGradient(W / 2, 960, 120, W / 2, 960, 740);
  centerVignette.addColorStop(0, 'rgba(20, 20, 20, 0.72)');
  centerVignette.addColorStop(0.58, 'rgba(20, 20, 20, 0.36)');
  centerVignette.addColorStop(1, 'rgba(20, 20, 20, 0)');
  ctx.fillStyle = centerVignette;
  ctx.fillRect(0, 220, W, 1480);

  // Localized radial contrast cushion behind top heading
  const titleHalo = ctx.createRadialGradient(W / 2, 410, 40, W / 2, 410, 440);
  titleHalo.addColorStop(0, 'rgba(20, 20, 20, 0.68)');
  titleHalo.addColorStop(0.65, 'rgba(20, 20, 20, 0.28)');
  titleHalo.addColorStop(1, 'rgba(20, 20, 20, 0)');
  ctx.fillStyle = titleHalo;
  ctx.fillRect(0, 220, W, 420);

  drawGlobalStardustOnCanvas(ctx, W, H);
  drawPrismSparklesCanvas(ctx, PRISM_BG_STARS, 0, 0, W, H, false, 2.3);
  drawPrismSparklesCanvas(ctx, PRISM_FG_LIST_STARS, 0, 0, W, H, true, 2.4);

  ctx.font = '800 52px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  const titleLines = wrapLines(ctx, 'Dự án bạn đã góp sức nhiều nhất', 880, 2);

  const projects = getAllParticipatedProjects(member);
  const listX = 88;
  const listW = W - 176;
  const count = Math.max(1, projects.length);
  const compactMode = count > 5;
  const ultraCompact = count > 8;
  const rowH = Math.min(220, Math.floor(1140 / count));
  const titleBlockH = titleLines.length * 66 + 40;
  const totalContentH = titleBlockH + rowH * count;
  const blockTopY = Math.max(320, Math.floor((1710 - 240 - totalContentH) / 2) + 240);

  ctx.save();
  ctx.shadowColor = 'rgba(10, 10, 14, 0.92)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 3;
  ctx.textBaseline = 'alphabetic';
  ctx.font = '800 52px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  const highlightStart = 'Dự án bạn đã góp sức nhiều nhất'.indexOf('góp sức nhiều nhất');
  let charOffset = 0;
  titleLines.forEach((line, idx) => {
    const lineStart = charOffset;
    const lineEnd = lineStart + line.length;
    const y = blockTopY + idx * 66;
    if (lineEnd <= highlightStart) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(line, W / 2, y);
    } else if (lineStart >= highlightStart) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#D9F99D';
      ctx.fillText(line, W / 2, y);
    } else {
      const splitAt = highlightStart - lineStart;
      const partWhite = line.slice(0, splitAt);
      const partLime = line.slice(splitAt);
      const wWhite = ctx.measureText(partWhite).width;
      const wLime = ctx.measureText(partLime).width;
      const lx = W / 2 - (wWhite + wLime) / 2;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(partWhite, lx, y);
      ctx.fillStyle = '#D9F99D';
      ctx.fillText(partLime, lx + wWhite, y);
    }
    charOffset += line.length + 1;
  });
  ctx.restore();

  let startY = blockTopY + titleBlockH;

  ctx.strokeStyle = 'rgba(251, 207, 232, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(listX, startY);
  ctx.lineTo(listX + listW, startY);
  ctx.stroke();

  for (let idx = 0; idx < projects.length; idx++) {
    const proj = projects[idx];
    const rowMidY = startY + rowH / 2;
    const [c1, c2, c3] = getVibrantProjectTileColors(proj.id, idx);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = idx === 0 ? '#FF85CF' : 'rgba(249, 168, 212, 0.92)';
    ctx.font = `800 ${ultraCompact ? 26 : compactMode ? 32 : 40}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
    ctx.fillText(`${idx + 1}`, listX, rowMidY);

    const thumbSize = ultraCompact ? 64 : compactMode ? 88 : 112;
    const tx = listX + 58;
    const ty = rowMidY - thumbSize / 2;
    ctx.save();
    drawRoundedRect(ctx, tx, ty, thumbSize, thumbSize, 16);
    ctx.clip();

    let drewImage = false;
    if (proj.imageUrl) {
      try {
        const img = await loadImage(proj.imageUrl);
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, tx, ty, thumbSize, thumbSize);
        drewImage = true;
      } catch {
        drewImage = false;
      }
    }

    if (!drewImage) {
      const tg = ctx.createLinearGradient(tx, ty, tx + thumbSize, ty + thumbSize);
      tg.addColorStop(0, c1);
      tg.addColorStop(0.52, c2);
      tg.addColorStop(1, c3);
      ctx.fillStyle = tg;
      ctx.fillRect(tx, ty, thumbSize, thumbSize);

      // Luminous prism highlight orb (no text)
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(tx + thumbSize * 0.8, ty + thumbSize * 0.2, thumbSize * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Subtle 4-point sparkle
      const sx = tx + thumbSize * 0.34;
      const sy = ty + thumbSize * 0.34;
      const sr = thumbSize * 0.14;
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(sx, sy - sr);
      ctx.lineTo(sx + sr * 0.22, sy - sr * 0.22);
      ctx.lineTo(sx + sr, sy);
      ctx.lineTo(sx + sr * 0.22, sy + sr * 0.22);
      ctx.lineTo(sx, sy + sr);
      ctx.lineTo(sx - sr * 0.22, sy + sr * 0.22);
      ctx.lineTo(sx - sr, sy);
      ctx.lineTo(sx - sr * 0.22, sy - sr * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, tx, ty, thumbSize, thumbSize, 16);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Full Project Name + Full Role/Impact without ellipsis truncation
    const textX = tx + thumbSize + 32;
    const textMaxW = listX + listW - textX - 12;

    const nameSize = ultraCompact ? 25 : compactMode ? 30 : 36;
    const roleSize = ultraCompact ? 19 : compactMode ? 23 : 27;
    ctx.font = `800 ${nameSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
    const nameLines = wrapLines(ctx, proj.name, textMaxW, ultraCompact ? 1 : 2);

    ctx.font = `600 ${roleSize}px "Be Vietnam Pro", sans-serif`;
    const cleanRole = stripScoreImpact(proj.role);
    const cleanImpact = stripScoreImpact(proj.impact).replace(/\s*·\s*/g, ' ');
    const roleText = cleanImpact
      ? cleanRole
        ? `${cleanRole} · ${cleanImpact}`
        : cleanImpact
      : cleanRole;
    const roleLines = wrapLines(ctx, roleText, textMaxW, ultraCompact ? 1 : 2);

    const nameLineH = nameSize * 1.18;
    const roleLineH = roleSize * 1.24;
    const blockH = nameLines.length * nameLineH + 6 + roleLines.length * roleLineH;
    let textY = rowMidY - blockH / 2 + nameSize * 0.85;

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const maxProjLineW = Math.max(
      200,
      ...nameLines.map((line) => ctx.measureText(line).width)
    );
    const pinkTitleGrad = ctx.createLinearGradient(textX, 0, textX + maxProjLineW, 0);
    pinkTitleGrad.addColorStop(0, '#FF5CB8');
    pinkTitleGrad.addColorStop(0.28, '#FF9CE0');
    pinkTitleGrad.addColorStop(0.5, '#FFF2FA');
    pinkTitleGrad.addColorStop(0.74, '#FF74C6');
    pinkTitleGrad.addColorStop(1, '#FF5CB8');
    ctx.fillStyle = pinkTitleGrad;
    ctx.shadowColor = 'rgba(244, 114, 182, 0.65)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 2;
    ctx.font = `800 ${nameSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
    nameLines.forEach((line) => {
      ctx.fillText(line, textX, textY);
      textY += nameLineH;
    });
    ctx.restore();

    textY += 4;
    ctx.save();
    ctx.shadowColor = 'rgba(18, 6, 16, 0.85)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = 'rgba(251, 207, 232, 0.92)';
    ctx.font = `600 ${roleSize}px "Be Vietnam Pro", sans-serif`;
    roleLines.forEach((line) => {
      ctx.fillText(line, textX, textY);
      textY += roleLineH;
    });
    ctx.restore();

    startY += rowH;
    ctx.strokeStyle = 'rgba(251, 207, 232, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(listX, startY);
    ctx.lineTo(listX + listW, startY);
    ctx.stroke();
  }

  await drawBrandFooter(ctx, '#D9F99D', `${member.name.toUpperCase()} · DẤU ẤN DỰ ÁN`);
}

async function renderSlide5RankCard(
  ctx: CanvasRenderingContext2D,
  member: MemberProfile,
  flipped = false
) {
  ctx.fillStyle = '#151624';
  ctx.fillRect(0, 0, W, H);
  drawLiveThermalBackdrop(ctx, 'pack', W, H);
  drawGlobalStardustOnCanvas(ctx, W, H);

  // Orbiting shimmering holographic stardust particles + slender silver 4-point stars
  const orbitColors = ['#CFFAFE', '#06B6D4', '#8B5CF6', '#FBBF24', '#FFFFFF'];
  ctx.save();
  for (let i = 0; i < 32; i++) {
    const angle = (i / 32) * Math.PI * 2;
    const rx = (0.36 + (i % 4) * 0.06) * W;
    const ry = (0.38 + (i % 3) * 0.05) * H;
    const px = W * 0.5 + Math.cos(angle) * rx;
    const py = H * 0.48 + Math.sin(angle) * ry;
    if (px > 130 && px < 950 && py > 260 && py < 1440) continue;
    const r = i % 4 === 0 ? 5 : i % 2 === 0 ? 3.5 : 2.5;
    const col = orbitColors[i % orbitColors.length];
    ctx.globalAlpha = 0.65;
    ctx.shadowColor = col;
    ctx.shadowBlur = 12;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  drawPrismSparklesCanvas(ctx, PRISM_BG_STARS, 0, 0, W, H, false, 2.3);

  const isLeader = isSuongLeader(member);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = isLeader ? '#FDE68A' : '#A5B4FC';
  ctx.font = '800 40px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillText(
    isLeader ? 'Thẻ Vinh Danh Thủ Lĩnh · 2026' : 'Thẻ Vinh Danh 2026 của bạn',
    W / 2,
    204
  );

  // Centered asymmetric card (strictly clipped, no top-left blurry corner halo)
  const cw = 780;
  const ch = 1140;
  const cx = (W - cw) / 2;
  const cy = 276;

  ctx.save();
  drawAsymmetricCardPath(ctx, cx, cy, cw, ch, 190, 36);
  const cardGrad = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
  if (isLeader) {
    cardGrad.addColorStop(0, '#FEF9C3');
    cardGrad.addColorStop(0.16, '#FDE047');
    cardGrad.addColorStop(0.42, '#F9A8D4');
    cardGrad.addColorStop(0.74, '#9333EA');
    cardGrad.addColorStop(1, '#3B0764');
  } else {
    cardGrad.addColorStop(0, '#FDE68A');
    cardGrad.addColorStop(0.22, '#A7F3D0');
    cardGrad.addColorStop(0.6, '#6366F1');
    cardGrad.addColorStop(1, '#4C1D95');
  }
  ctx.fillStyle = cardGrad;
  ctx.fill();
  ctx.clip();

  if (isLeader) {
    drawLeaderCardFoilOverlay(ctx, cx, cy, cw, ch, 190, 36);
  }

  // Contained subtle diagonal metallic sheen inside clipped card
  const sheen5 = ctx.createLinearGradient(cx, cy, cx + cw * 0.85, cy + ch * 0.65);
  sheen5.addColorStop(0, 'rgba(255,255,255,0.22)');
  sheen5.addColorStop(0.45, 'rgba(255,255,255,0.06)');
  sheen5.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen5;
  ctx.fillRect(cx, cy, cw, ch);

  drawCardStardust(ctx, cx, cy, cw, ch, 64);

  const stripW = 110;
  ctx.fillStyle = isLeader ? 'rgba(254,249,195,0.42)' : 'rgba(255,255,255,0.26)';
  ctx.fillRect(cx + cw - stripW, cy, stripW, ch);
  ctx.strokeStyle = isLeader ? 'rgba(254,240,138,0.55)' : 'rgba(255,255,255,0.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + cw - stripW, cy);
  ctx.lineTo(cx + cw - stripW, cy + ch);
  ctx.stroke();

  await drawUnicornBadge(
    ctx,
    cx + cw - stripW / 2,
    cy + 84,
    40,
    isLeader ? 'rgba(133,77,14,0.48)' : 'rgba(10,10,10,0.35)'
  );

  ctx.save();
  ctx.translate(cx + cw - stripW / 2, cy + ch / 2 + 40);
  ctx.rotate(Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0A0A0A';
  ctx.font = isLeader
    ? '800 29px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif'
    : '800 32px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillText(
    isLeader ? '2026 WRAPPED   ·   THỦ LĨNH   ·   VINH DANH' : '2026 WRAPPED  ·  NHÀ UNICORN',
    0,
    0
  );
  ctx.restore();

  const contentX = cx + 60;
  const contentMaxW = cw - stripW - 104;

  if (!flipped) {
    // FRONT FACE
    const pSize = 390;
    const px = cx + 60;
    const py = cy + 68;
    ctx.save();
    ctx.beginPath();
    ctx.arc(px + pSize / 2, py + pSize / 2, pSize / 2 + (isLeader ? 10 : 8), 0, Math.PI * 2);
    if (isLeader) {
      const haloGrad = ctx.createLinearGradient(px, py, px + pSize, py + pSize);
      haloGrad.addColorStop(0, '#FEF9C3');
      haloGrad.addColorStop(0.5, '#FDE047');
      haloGrad.addColorStop(1, '#F472B6');
      ctx.fillStyle = haloGrad;
    } else {
      ctx.fillStyle = '#CFFAFE';
    }
    ctx.fill();
    if (isLeader) {
      ctx.beginPath();
      ctx.arc(px + pSize / 2, py + pSize / 2, pSize / 2 + 20, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.58)';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.restore();
    await drawMemberPortrait(ctx, member, px, py, pSize, true);
    if (isLeader) {
      drawLeaderCrownBadge(ctx, px + pSize / 2, py - 4, 34);
    }

    // Full member name (single line)
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if (isLeader) {
      ctx.fillStyle = '#FEF08A';
      ctx.font = '800 22px "Be Vietnam Pro", sans-serif';
      ctx.fillText('NGƯỜI ĐỨNG ĐẦU NHÀ UNICORN', contentX, cy + 516);
    }
    let nameFontSize = 58;
    ctx.font = `800 ${nameFontSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
    while (nameFontSize > 32 && ctx.measureText(member.name).width > contentMaxW) {
      nameFontSize -= 2;
      ctx.font = `800 ${nameFontSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
    }
    const nameStartY = cy + 566;
    ctx.save();
    ctx.fillStyle = isLeader ? '#FEF08A' : '#FF79C6';
    ctx.shadowColor = isLeader ? 'rgba(254, 240, 138, 0.48)' : 'rgba(244, 114, 182, 0.55)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 2;
    ctx.fillText(member.name, contentX, nameStartY);
    ctx.restore();

    // Full "Thành viên trong nhà · Unicorn House 2026"
    const afterNameY = nameStartY;
    ctx.fillStyle = isLeader ? 'rgba(255,255,255,0.95)' : '#FBCFE8';
    ctx.font = '600 28px "Be Vietnam Pro", sans-serif';
    const identityLine = `${member.role} · ${member.department}`;
    const identityLines = wrapLines(ctx, identityLine, contentMaxW, 2);
    identityLines.forEach((line, idx) => {
      ctx.fillText(line, contentX, afterNameY + 54 + idx * 38);
    });

    const divY = Math.max(cy + 876, afterNameY + 54 + identityLines.length * 38 + 26);
    ctx.strokeStyle = isLeader ? 'rgba(254,240,138,0.58)' : 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(contentX, divY);
    ctx.lineTo(contentX + contentMaxW, divY);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.font = '700 24px "Be Vietnam Pro", sans-serif';
    ctx.fillText('THỜI GIAN ĐỒNG HÀNH', contentX, divY + 58);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 50px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
    ctx.fillText(`${formatMemberNumber(getMemberMinutes(member))} phút`, contentX, divY + 132);
  } else {
    // BACK FACE (Danh sách dự án & vai trò)
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    ctx.fillStyle = isLeader ? '#422006' : '#BE185D';
    let nameFontSize = 52;
    ctx.font = `800 ${nameFontSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
    while (nameFontSize > 30 && ctx.measureText(member.name).width > contentMaxW) {
      nameFontSize -= 2;
      ctx.font = `800 ${nameFontSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
    }
    ctx.fillText(member.name, contentX, cy + 150);

    const boxY = cy + 150 + nameFontSize * 1.12 + 22;
    const boxBottom = cy + 1018;
    const boxH = boxBottom - boxY;
    ctx.save();
    drawRoundedRect(ctx, contentX, boxY, contentMaxW, boxH, 36);
    ctx.fillStyle = isLeader ? 'rgba(30, 11, 54, 0.68)' : 'rgba(15, 23, 42, 0.64)';
    ctx.fill();
    ctx.strokeStyle = isLeader ? 'rgba(254, 240, 138, 0.4)' : 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    const projects = member.projects.slice(0, 5);
    const rowStep = (boxH - 32) / Math.max(1, projects.length);
    projects.forEach((proj, idx) => {
      const rowY = boxY + 24 + idx * rowStep;
      if (idx > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(contentX + 28, rowY - 10);
        ctx.lineTo(contentX + contentMaxW - 28, rowY - 10);
        ctx.stroke();
      }

      ctx.fillStyle = '#FDE68A';
      ctx.font = '700 26px "Be Vietnam Pro", sans-serif';
      ctx.fillText(`${idx + 1}`, contentX + 28, rowY + 26);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 26px "Be Vietnam Pro", sans-serif';
      const pLines = wrapLines(ctx, proj.name, contentMaxW - 96, 2);
      pLines.forEach((line, li) => {
        ctx.fillText(line, contentX + 66, rowY + 26 + li * 30);
      });

      const roleStartY = rowY + 26 + pLines.length * 30 + 2;
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.font = '500 21px "Be Vietnam Pro", sans-serif';
      const cleanRole = stripScoreImpact(proj.role);
      const cleanImpact = stripScoreImpact(proj.impact).replace(/\s*·\s*/g, ' ');
      const roleText = cleanImpact
        ? cleanRole
          ? `${cleanRole} · ${cleanImpact}`
          : cleanImpact
        : cleanRole;
      const rLines = wrapLines(ctx, roleText, contentMaxW - 96, 2);
      rLines.forEach((line, li) => {
        ctx.fillText(line, contentX + 66, roleStartY + li * 25);
      });
    });

    const formattedBackMins = `${formatMemberNumber(getMemberMinutes(member))} phút`;
    ctx.font = '700 25px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
    const minsW = ctx.measureText(formattedBackMins).width;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(formattedBackMins, contentX + contentMaxW, cy + 1076);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FDE68A';
    const archMaxW = Math.max(120, contentMaxW - minsW - 18);
    let archText = member.personality.archetype;
    while (archText.length > 3 && ctx.measureText(archText).width > archMaxW) {
      archText = `${archText.slice(0, -2)}…`;
    }
    ctx.fillText(archText, contentX, cy + 1076);
  }

  ctx.restore();

  // Crisp 3px border around card frame (no blurry outer glow)
  ctx.save();
  drawAsymmetricCardPath(ctx, cx, cy, cw, ch, 190, 36);
  ctx.strokeStyle = isLeader ? 'rgba(254,240,138,0.78)' : 'rgba(255,255,255,0.38)';
  ctx.lineWidth = isLeader ? 4 : 3;
  ctx.stroke();
  ctx.restore();

  // Foreground iridescent 4-point prism stars overlapping Top 50 card borders
  drawPrismSparklesCanvas(ctx, PRISM_FG_CARD_STARS, cx, cy, cw, ch, true, 2.45);

  await drawBrandFooter(
    ctx,
    isLeader ? '#FDE68A' : '#67E8F9',
    `${member.name.toUpperCase()} · ${isLeader ? 'THỦ LĨNH NHÀ UNICORN 2026' : 'THẺ VINH DANH 2026'}`
  );
}

export async function renderSlidePngBlob(
  member: MemberProfile,
  slideIndex: number,
  options?: SlideExportOptions
): Promise<Blob> {
  if (slideIndex === 5) {
    return exportRecapPosterBlob(member);
  }

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue with available fonts
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  switch (slideIndex) {
    case 0:
      await renderSlide1Intro(ctx, member);
      break;
    case 1:
      await renderSlide2Days(ctx, member);
      break;
    case 2:
      await renderSlide3Personality(ctx, member, Boolean(options?.slide3Flipped));
      break;
    case 3:
      await renderSlide4Projects(ctx, member);
      break;
    case 4:
    default:
      await renderSlide5RankCard(ctx, member, Boolean(options?.slide5Flipped));
      break;
  }

  // Full-frame vintage TV static dust & CRT scanline overlay matching live FilmGrainOverlay (z-40)
  applyFilmGrainToCanvas(ctx, W, H, 22);

  return canvasToBlob(canvas);
}

export async function downloadSlidePng(
  member: MemberProfile,
  slideIndex: number,
  options?: SlideExportOptions
): Promise<Blob> {
  const blob = await renderSlidePngBlob(member, slideIndex, options);
  triggerBlobDownload(blob, 'Unicorn Wrapped 2026.jpg');
  return blob;
}

async function renderAlumniPage1Welcome(
  ctx: CanvasRenderingContext2D,
  alumni: AlumniProfile
) {
  const isFounder = isFounderAlumni(alumni);
  const fullName = getAlumniDisplayName(alumni, !isFounder);
  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, W, H);
  drawLiveThermalBackdrop(ctx, 'intro', W, H);

  const scrim = ctx.createRadialGradient(W / 2, 1120, 90, W / 2, 1120, 650);
  scrim.addColorStop(0, 'rgba(20,20,20,0.86)');
  scrim.addColorStop(0.58, 'rgba(20,20,20,0.46)');
  scrim.addColorStop(1, 'rgba(20,20,20,0)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 620, W, H - 620);

  drawGlobalStardustOnCanvas(ctx, W, H);
  drawPrismSparklesCanvas(ctx, PRISM_BG_STARS, 0, 0, W, H, false, 2.15);

  const pillW = 468;
  const pillH = 64;
  const pillX = (W - pillW) / 2;
  const pillY = 112;
  ctx.save();
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 32);
  ctx.fillStyle = 'rgba(20, 20, 24, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  await drawUnicornBadge(ctx, pillX + 36, pillY + pillH / 2, 22, 'rgba(249,168,212,0.5)');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FBCFE8';
  ctx.font = '800 24px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillText('UNICORN WRAPPED 2026', pillX + 74, pillY + pillH / 2 + 1);

  if (isFounder) {
    await drawFullPortraitContain(
      ctx,
      { ...alumni, name: fullName },
      W / 2,
      236,
      740,
      480,
      28,
      'rainbow'
    );
  } else {
    const pSize = 460;
    const px = (W - pSize) / 2;
    const py = 264;
    const pRadius = pSize / 2;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.72)';
    ctx.shadowBlur = 50;
    ctx.shadowOffsetY = 22;
    ctx.beginPath();
    ctx.arc(px + pRadius, py + pRadius, pRadius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = '#1d1d20';
    ctx.fill();
    ctx.restore();

    await drawMemberPortrait(
      ctx,
      { ...alumni, name: fullName },
      px,
      py,
      pSize,
      true
    );

    ctx.save();
    ctx.beginPath();
    ctx.arc(px + pRadius, py + pRadius, pRadius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(249,168,212,0.55)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  const welcomeY = isFounder ? 842 : 872;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#F9A8D4';
  ctx.font = '800 44px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillText('Chào mừng', W / 2, welcomeY);
  ctx.restore();

  let nameSize = 84;
  ctx.font = `800 ${nameSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  while (nameSize > 38 && ctx.measureText(fullName).width > 940) {
    nameSize -= 2;
    ctx.font = `800 ${nameSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  }
  const nameY = isFounder ? 948 : 982;
  ctx.save();
  const measuredNameW = Math.max(240, ctx.measureText(fullName).width);
  const nameGrad = ctx.createLinearGradient(
    W / 2 - measuredNameW / 2,
    0,
    W / 2 + measuredNameW / 2,
    0
  );
  nameGrad.addColorStop(0, '#FF6EC7');
  nameGrad.addColorStop(0.25, '#FF9ED8');
  nameGrad.addColorStop(0.5, '#FCE7F3');
  nameGrad.addColorStop(0.75, '#FF9ED8');
  nameGrad.addColorStop(1, '#FF6EC7');
  ctx.fillStyle = nameGrad;
  ctx.shadowColor = 'rgba(244, 114, 182, 0.58)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 3;
  ctx.fillText(fullName, W / 2, nameY);
  ctx.restore();

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#FBCFE8';
  ctx.font = '800 52px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  const backLines = wrapLines(
    ctx,
    isFounder ? 'đến với thế giới nhà Unicorn' : 'trở về với nhà Unicorn',
    900,
    2
  );
  backLines.forEach((line, i) => {
    ctx.fillText(line, W / 2, nameY + 94 + i * 66);
  });
  ctx.restore();

  await drawBrandFooter(
    ctx,
    '#F9A8D4',
    isFounder
      ? `${fullName.toUpperCase()} · THẾ GIỚI NHÀ UNICORN`
      : `${fullName.toUpperCase()} · TRỞ VỀ NHÀ UNICORN`
  );
}

async function renderAlumniPage2Prompt(
  ctx: CanvasRenderingContext2D,
  alumni: AlumniProfile
) {
  const isFounder = isFounderAlumni(alumni);
  const fullName = getAlumniDisplayName(alumni, !isFounder);
  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, W, H);
  drawLiveThermalBackdrop(ctx, 'days', W, H);

  const centerGlow = ctx.createRadialGradient(W / 2, 900, 60, W / 2, 900, 600);
  centerGlow.addColorStop(0, 'rgba(20, 20, 24, 0.62)');
  centerGlow.addColorStop(0.65, 'rgba(20, 20, 24, 0.28)');
  centerGlow.addColorStop(1, 'rgba(20, 20, 24, 0)');
  ctx.fillStyle = centerGlow;
  ctx.fillRect(0, 280, W, 1280);

  drawGlobalStardustOnCanvas(ctx, W, H);
  drawPrismSparklesCanvas(ctx, PRISM_BG_STARS, 0, 0, W, H, false, 2.25);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.save();
  ctx.fillStyle = '#F9A8D4';
  ctx.font = '800 32px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillText(
    isFounder ? 'TRI ÂN NGƯỜI ĐẶT NỀN MÓNG' : 'KÝ ỨC ĐỒNG HÀNH',
    W / 2,
    610
  );

  const message = isFounder
    ? 'Từ tận đáy lòng, chúng em trân quý từng viên gạch đầu tiên và tất cả yêu thương mà chị đã dày công tạo dựng.'
    : `Hãy cùng nhau xem lại những khoảnh khắc ${fullName} đã đồng hành cùng nhà Unicorn trong những năm qua.`;
  ctx.font = isFounder
    ? '800 54px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif'
    : '800 58px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  const lines = wrapLines(ctx, message, 860, 6);
  const startY = 740;
  ctx.shadowColor = 'rgba(244, 114, 182, 0.42)';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#FBCFE8';
  lines.forEach((line, idx) => {
    ctx.fillText(line, W / 2, startY + idx * 78);
  });
  ctx.restore();

  await drawBrandFooter(
    ctx,
    '#F9A8D4',
    isFounder
      ? `${fullName.toUpperCase()} · TRI ÂN UNICORN`
      : `${fullName.toUpperCase()} · KÝ ỨC UNICORN`
  );
}

async function renderAlumniPage3Memories(
  ctx: CanvasRenderingContext2D,
  alumni: AlumniProfile,
  photoIndex = 0
) {
  const isFounder = isFounderAlumni(alumni);
  const fullName = getAlumniDisplayName(alumni, !isFounder);
  const gallery = getEffectiveAlumniGalleryPhotos(alumni).map((item) => item.src);
  const hasPhotos = gallery.length > 0;
  const safeIdx = hasPhotos ? Math.max(0, Math.min(gallery.length - 1, photoIndex)) : 0;
  const photoSrc = hasPhotos ? gallery[safeIdx] : '';

  ctx.fillStyle = '#151624';
  ctx.fillRect(0, 0, W, H);
  drawLiveThermalBackdrop(ctx, 'pack', W, H);
  drawGlobalStardustOnCanvas(ctx, W, H);
  drawPrismSparklesCanvas(ctx, PRISM_BG_STARS, 0, 0, W, H, false, 2.3);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#F9A8D4';
  ctx.font = '800 40px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillText('Khoảnh khắc Nhà Unicorn', W / 2, 204);

  const cw = 780;
  const ch = 1140;
  const cx = (W - cw) / 2;
  const cy = 276;

  ctx.save();
  drawAsymmetricCardPath(ctx, cx, cy, cw, ch, 190, 36);
  const cardGrad = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
  if (isFounder) {
    cardGrad.addColorStop(0, '#FDE047');
    cardGrad.addColorStop(0.24, '#FB7185');
    cardGrad.addColorStop(0.48, '#EC4899');
    cardGrad.addColorStop(0.74, '#8B5CF6');
    cardGrad.addColorStop(1, '#06B6D4');
  } else {
    cardGrad.addColorStop(0, '#FDE68A');
    cardGrad.addColorStop(0.22, '#A7F3D0');
    cardGrad.addColorStop(0.6, '#6366F1');
    cardGrad.addColorStop(1, '#4C1D95');
  }
  ctx.fillStyle = cardGrad;
  ctx.fill();
  ctx.clip();

  drawCardStardust(ctx, cx, cy, cw, ch, 64);

  const stripW = 110;
  ctx.fillStyle = isFounder ? 'rgba(255,253,245,0.52)' : 'rgba(255,255,255,0.34)';
  ctx.fillRect(cx + cw - stripW, cy, stripW, ch);
  ctx.strokeStyle = isFounder ? 'rgba(253,224,71,0.72)' : 'rgba(249,168,212,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + cw - stripW, cy);
  ctx.lineTo(cx + cw - stripW, cy + ch);
  ctx.stroke();

  await drawUnicornBadge(
    ctx,
    cx + cw - stripW / 2,
    cy + 84,
    40,
    isFounder ? 'rgba(112,26,117,0.42)' : 'rgba(131,24,67,0.35)'
  );

  ctx.save();
  ctx.translate(cx + cw - stripW / 2, cy + ch / 2 + 40);
  ctx.rotate(Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isFounder ? '#701A75' : '#831843';
  ctx.font = '800 32px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillText(
    hasPhotos
      ? `2026 WRAPPED  ·  ${String(safeIdx + 1).padStart(2, '0')} / ${gallery.length}`
      : '2026 WRAPPED  ·  KỶ NIỆM RIÊNG',
    0,
    0
  );
  ctx.restore();

  const contentX = cx + 52;
  const contentMaxW = cw - stripW - 88;
  const frameY = cy + 68;
  const frameH = 630;

  if (hasPhotos && photoSrc) {
    try {
      const img = await loadImage(photoSrc);
      const scale = Math.min(contentMaxW / img.width, frameH / img.height);
      const dw = Math.round(img.width * scale);
      const dh = Math.round(img.height * scale);
      const dx = contentX + Math.round((contentMaxW - dw) / 2);
      const dy = frameY + Math.round((frameH - dh) / 2);

      ctx.save();
      drawRoundedRect(ctx, dx, dy, dw, dh, 28);
      ctx.clip();
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();

      if (isFounder) {
        ctx.save();
        drawRoundedRect(ctx, dx, dy, dw, dh, 28);
        const pGrad = ctx.createLinearGradient(dx, dy, dx + dw, dy + dh);
        pGrad.addColorStop(0, '#FDE047');
        pGrad.addColorStop(0.36, '#FF4DA6');
        pGrad.addColorStop(0.72, '#22D3EE');
        pGrad.addColorStop(1, '#A855F7');
        ctx.strokeStyle = pGrad;
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.restore();
      }
    } catch {
      ctx.save();
      drawRoundedRect(ctx, contentX, frameY, contentMaxW, frameH, 28);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.fill();
      ctx.restore();
    }

    const badgeText = `ẢNH ${String(safeIdx + 1).padStart(2, '0')} / ${gallery.length}`;
    ctx.font = '800 26px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
    const bw = ctx.measureText(badgeText).width + 32;
    ctx.save();
    drawRoundedRect(ctx, contentX, cy + 748, bw, 42, 12);
    ctx.fillStyle = isFounder ? 'rgba(46, 16, 101, 0.72)' : 'rgba(15, 23, 42, 0.45)';
    ctx.fill();
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isFounder ? '#FEF08A' : '#F9A8D4';
    ctx.fillText(badgeText, contentX + 16, cy + 769);

    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = isFounder ? '#FFFFFF' : '#FBCFE8';
    ctx.font = '800 54px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
    ctx.fillText('Ký ức Nhà Unicorn', contentX, cy + 858);

    ctx.fillStyle = isFounder ? 'rgba(255,255,255,0.94)' : '#F9A8D4';
    ctx.font = '600 26px "Be Vietnam Pro", sans-serif';
    ctx.fillText(`Cùng ${fullName}`, contentX, cy + 908);

    ctx.strokeStyle = isFounder ? 'rgba(254,240,138,0.55)' : 'rgba(249,168,212,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(contentX, cy + 950);
    ctx.lineTo(contentX + contentMaxW, cy + 950);
    ctx.stroke();

    ctx.fillStyle = isFounder ? '#FEF08A' : '#F9A8D4';
    ctx.font = '700 22px "Be Vietnam Pro", sans-serif';
    ctx.fillText('THỨ TỰ ẢNH', contentX, cy + 1002);
    ctx.fillText('ĐỒNG HÀNH', contentX + 286, cy + 1002);

    ctx.fillStyle = isFounder ? '#FFFFFF' : '#FBCFE8';
    ctx.font = '800 46px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
    ctx.fillText(`#${safeIdx + 1} / ${gallery.length}`, contentX, cy + 1068);
    ctx.font = '800 36px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
    ctx.fillText(
      `${formatAlumniNumber(alumni.minutesTogether)} phút`,
      contentX + 286,
      cy + 1068
    );
  } else {
    const pSize = 270;
    const centerX = contentX + contentMaxW / 2;
    const py = frameY + 120;

    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, py + pSize / 2, pSize / 2 + 8, 0, Math.PI * 2);
    ctx.fillStyle = '#F9A8D4';
    ctx.fill();
    ctx.restore();
    await drawMemberPortrait(
      ctx,
      { ...alumni, name: fullName },
      centerX - pSize / 2,
      py,
      pSize,
      true
    );

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#F9A8D4';
    ctx.font = '800 26px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
    ctx.fillText('BỘ ẢNH KỶ NIỆM RIÊNG', centerX, py + pSize + 76);

    ctx.fillStyle = '#FBCFE8';
    ctx.font = '800 44px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
    const emptyTitleLines = wrapLines(ctx, `Ký ức riêng của ${fullName}`, contentMaxW, 2);
    emptyTitleLines.forEach((line, i) => {
      ctx.fillText(line, centerX, py + pSize + 146 + i * 54);
    });

    ctx.fillStyle = '#F9A8D4';
    ctx.font = '600 28px "Be Vietnam Pro", sans-serif';
    const emptySubLines = wrapLines(
      ctx,
      'Bộ ảnh kỷ niệm riêng đang được Admin cập nhật cho hồ sơ này.',
      contentMaxW - 24,
      3
    );
    emptySubLines.forEach((line, i) => {
      ctx.fillText(line, centerX, py + pSize + 276 + i * 40);
    });
  }

  ctx.restore();

  ctx.save();
  drawAsymmetricCardPath(ctx, cx, cy, cw, ch, 190, 36);
  ctx.strokeStyle = 'rgba(249,168,212,0.45)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  drawPrismSparklesCanvas(ctx, PRISM_FG_CARD_STARS, cx, cy, cw, ch, true, 2.45);
  await drawBrandFooter(ctx, '#F9A8D4', `${fullName.toUpperCase()} · BỘ ẢNH KỶ NIỆM`);
}

async function renderAlumniPage4TimePoster(
  ctx: CanvasRenderingContext2D,
  alumni: AlumniProfile
) {
  const isFounder = isFounderAlumni(alumni);
  const fullName = getAlumniDisplayName(alumni, !isFounder);
  const formattedMinutes = formatAlumniNumber(alumni.minutesTogether);

  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, W, H);
  drawLiveThermalBackdrop(ctx, 'poster', W, H);

  const scrim = ctx.createRadialGradient(W / 2, 920, 80, W / 2, 920, 660);
  scrim.addColorStop(0, 'rgba(20, 20, 20, 0.84)');
  scrim.addColorStop(0.6, 'rgba(20, 20, 20, 0.44)');
  scrim.addColorStop(1, 'rgba(20, 20, 20, 0)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 220, W, 1480);

  drawGlobalStardustOnCanvas(ctx, W, H);
  drawPrismSparklesCanvas(ctx, PRISM_BG_STARS, 0, 0, W, H, false, 2.2);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#F9A8D4';
  ctx.font = '800 32px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillText('THỜI GIAN ĐỒNG HÀNH', W / 2, 376);

  const minuteText = `${formattedMinutes}`;
  let minFontSize = 166;
  ctx.font = `800 ${minFontSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  while (minFontSize > 104 && ctx.measureText(minuteText).width > 900) {
    minFontSize -= 6;
    ctx.font = `800 ${minFontSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  }

  ctx.save();
  const minGrad = ctx.createLinearGradient(0, 440, 0, 670);
  minGrad.addColorStop(0, '#FCE7F3');
  minGrad.addColorStop(0.45, '#FBCFE8');
  minGrad.addColorStop(1, '#FF79C6');
  ctx.shadowColor = 'rgba(244, 114, 182, 0.5)';
  ctx.shadowBlur = 42;
  ctx.fillStyle = minGrad;
  ctx.fillText(minuteText, W / 2, 640);
  ctx.restore();

  ctx.save();
  ctx.shadowColor = 'rgba(244, 114, 182, 0.45)';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#FF79C6';
  ctx.font = '800 66px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillText('phút', W / 2, 742);
  ctx.restore();

  // Poster Tribute Section matching Slide 6 aesthetic
  const boxX = 96;
  const boxW = W - 192;
  const boxY = 950;

  ctx.strokeStyle = 'rgba(255, 121, 198, 0.34)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(boxX, boxY);
  ctx.lineTo(boxX + boxW, boxY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#F9A8D4';
  ctx.font = '800 30px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillText('TRÂN TRỌNG', W / 2, boxY + 84);

  ctx.fillStyle = '#FBCFE8';
  ctx.font = '800 42px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  const highlightText = isFounder
    ? `${formattedMinutes} phút đồng hành cùng dự án`
    : `${formattedMinutes} phút đồng hành cùng nhà Unicorn`;
  const highlightLines = wrapLines(ctx, highlightText, boxW - 24, 3);
  highlightLines.forEach((line, idx) => {
    ctx.fillText(line, W / 2, boxY + 162 + idx * 58);
  });

  const msgStartY = boxY + 162 + highlightLines.length * 58 + 38;
  ctx.fillStyle = '#F9A8D4';
  ctx.font = '500 32px "Be Vietnam Pro", sans-serif';
  const tributeCopy = isFounder
    ? 'Trân trọng cảm ơn chị vì đã gửi gắm cả tâm huyết và yêu thương, trở thành điểm tựa vững vàng trong từng khoảnh khắc tuyệt vời của dự án.'
    : 'Cảm ơn vì luôn là một mảnh ghép rất đáng trân quý với mỗi khoảnh khắc tuyệt vời của nhà Unicorn.';
  const msgLines = wrapLines(ctx, tributeCopy, boxW - 36, 5);
  msgLines.forEach((line, idx) => {
    ctx.fillText(line, W / 2, msgStartY + idx * 48);
  });

  await drawBrandFooter(
    ctx,
    '#FF79C6',
    `${fullName.toUpperCase()} · ${formattedMinutes} PHÚT`
  );
}

async function renderAlumniPage5HonorCard(
  ctx: CanvasRenderingContext2D,
  alumni: AlumniProfile
) {
  const isFounder = isFounderAlumni(alumni);
  const formattedMinutes = formatAlumniNumber(alumni.minutesTogether);
  const cardName = isFounder ? getAlumniDisplayName(alumni, false) : alumni.name;

  ctx.fillStyle = '#151624';
  ctx.fillRect(0, 0, W, H);
  drawLiveThermalBackdrop(ctx, 'pack', W, H);
  drawGlobalStardustOnCanvas(ctx, W, H);

  const orbitColors = ['#FCE7F3', '#F9A8D4', '#FF79C6', '#FBCFE8', '#FF9ED8'];
  ctx.save();
  for (let i = 0; i < 32; i++) {
    const angle = (i / 32) * Math.PI * 2;
    const rx = (0.36 + (i % 4) * 0.06) * W;
    const ry = (0.38 + (i % 3) * 0.05) * H;
    const px = W * 0.5 + Math.cos(angle) * rx;
    const py = H * 0.48 + Math.sin(angle) * ry;
    if (px > 130 && px < 950 && py > 220 && py < 1440) continue;
    const r = i % 4 === 0 ? 5 : i % 2 === 0 ? 3.5 : 2.5;
    const col = orbitColors[i % orbitColors.length];
    ctx.globalAlpha = 0.65;
    ctx.shadowColor = col;
    ctx.shadowBlur = 12;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  drawPrismSparklesCanvas(ctx, PRISM_BG_STARS, 0, 0, W, H, false, 2.3);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#F9A8D4';
  ctx.font = '800 40px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillText('Thẻ Tên Vinh Danh 2026', W / 2, isFounder ? 174 : 186);

  const cw = 780;
  const ch = isFounder ? 950 : 1280;
  const cx = (W - cw) / 2;
  const cy = isFounder ? 226 : 238;

  ctx.save();
  drawAsymmetricCardPath(ctx, cx, cy, cw, ch, 190, 36);
  const cardGrad = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
  if (isFounder) {
    cardGrad.addColorStop(0, '#FDE047');
    cardGrad.addColorStop(0.24, '#FB7185');
    cardGrad.addColorStop(0.48, '#EC4899');
    cardGrad.addColorStop(0.74, '#8B5CF6');
    cardGrad.addColorStop(1, '#06B6D4');
  } else {
    cardGrad.addColorStop(0, '#FDE68A');
    cardGrad.addColorStop(0.22, '#A7F3D0');
    cardGrad.addColorStop(0.6, '#6366F1');
    cardGrad.addColorStop(1, '#4C1D95');
  }
  ctx.fillStyle = cardGrad;
  ctx.fill();
  ctx.clip();

  const sheen = ctx.createLinearGradient(cx, cy, cx + cw * 0.85, cy + ch * 0.65);
  sheen.addColorStop(0, 'rgba(255,255,255,0.24)');
  sheen.addColorStop(0.45, 'rgba(255,255,255,0.06)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(cx, cy, cw, ch);

  drawCardStardust(ctx, cx, cy, cw, ch, 64);

  const stripW = 110;
  ctx.fillStyle = isFounder ? 'rgba(255,253,245,0.52)' : 'rgba(255,255,255,0.34)';
  ctx.fillRect(cx + cw - stripW, cy, stripW, ch);
  ctx.strokeStyle = isFounder ? 'rgba(253,224,71,0.72)' : 'rgba(249,168,212,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + cw - stripW, cy);
  ctx.lineTo(cx + cw - stripW, cy + ch);
  ctx.stroke();

  await drawUnicornBadge(
    ctx,
    cx + cw - stripW / 2,
    cy + 84,
    40,
    isFounder ? 'rgba(112,26,117,0.42)' : 'rgba(131,24,67,0.35)'
  );

  ctx.save();
  ctx.translate(cx + cw - stripW / 2, cy + ch / 2 + 40);
  ctx.rotate(Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isFounder ? '#701A75' : '#831843';
  ctx.font = '800 30px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  ctx.fillText('2026 WRAPPED   ·   VINH DANH', 0, 0);
  ctx.restore();

  const contentX = cx + 60;
  const contentMaxW = cw - stripW - 104;
  const contentCenterX = contentX + contentMaxW / 2;

  // Portrait centered inside main card area
  if (isFounder) {
    await drawFullPortraitContain(
      ctx,
      { ...alumni, name: cardName },
      contentCenterX,
      cy + 46,
      Math.min(380, contentMaxW),
      230,
      20,
      'rainbow'
    );
  } else {
    const pSize = 276;
    const px = contentCenterX - pSize / 2;
    const py = cy + 56;
    ctx.save();
    ctx.beginPath();
    ctx.arc(contentCenterX, py + pSize / 2, pSize / 2 + 8, 0, Math.PI * 2);
    ctx.fillStyle = '#F9A8D4';
    ctx.fill();
    ctx.restore();
    await drawMemberPortrait(
      ctx,
      alumni,
      px,
      py,
      pSize,
      true
    );
  }

  // Honor label pill (Zero #rank / zero score)
  const pillText = isFounder ? 'KHÁCH MỜI ĐẶC BIỆT' : 'VINH DANH NHÀ UNICORN';
  const pillY = isFounder ? cy + 312 : cy + 372;
  ctx.font = '800 24px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif';
  const pillW = ctx.measureText(pillText).width + 40;
  ctx.save();
  drawRoundedRect(ctx, contentCenterX - pillW / 2, pillY, pillW, 44, 12);
  ctx.fillStyle = isFounder ? 'rgba(46, 16, 101, 0.74)' : 'rgba(15, 23, 42, 0.45)';
  ctx.fill();
  ctx.strokeStyle = isFounder ? 'rgba(253, 224, 71, 0.65)' : 'rgba(249, 168, 212, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isFounder ? '#FEF08A' : '#F9A8D4';
  ctx.fillText(pillText, contentCenterX, pillY + 23);

  // Name on Honor Card (strictly 1 single unbroken line)
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = isFounder ? '#FFFFFF' : '#FCE7F3';
  let nameFontSize = isFounder ? 52 : 56;
  ctx.font = `800 ${nameFontSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  while (nameFontSize > 26 && ctx.measureText(cardName).width > contentMaxW) {
    nameFontSize -= 2;
    ctx.font = `800 ${nameFontSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  }
  const nameStartY = isFounder ? cy + 422 : cy + 492;
  ctx.save();
  ctx.shadowColor = isFounder ? 'rgba(88, 28, 135, 0.72)' : 'rgba(244, 114, 182, 0.45)';
  ctx.shadowBlur = 16;
  ctx.fillText(cardName, contentCenterX, nameStartY);
  ctx.restore();

  // Prominent Danh hiệu Thẻ Tên centered box (balanced wrapping so no orphan last word)
  const titleBoxY = nameStartY + Math.round(nameFontSize * 0.45) + 28;
  const titleFontSize = isFounder ? 30 : 34;
  ctx.font = `800 ${titleFontSize}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  const titleLines = balanceWrapLines(ctx, alumni.cardTitle, contentMaxW - 36);
  const titleLineH = isFounder ? 38 : 40;
  const titleBoxH = Math.max(isFounder ? 86 : 88, titleLines.length * titleLineH + 34);
  ctx.save();
  drawRoundedRect(ctx, contentX, titleBoxY, contentMaxW, titleBoxH, 24);
  ctx.fillStyle = isFounder ? 'rgba(46, 16, 101, 0.72)' : 'rgba(15, 23, 42, 0.58)';
  ctx.fill();
  ctx.strokeStyle = isFounder ? 'rgba(253, 224, 71, 0.65)' : 'rgba(249, 168, 212, 0.52)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = isFounder ? '#FEF08A' : '#FF9ED8';
  ctx.textBaseline = 'middle';
  const firstTitleY =
    titleBoxY + titleBoxH / 2 - ((titleLines.length - 1) * titleLineH) / 2;
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, contentCenterX, firstTitleY + idx * titleLineH);
  });

  // Non-founder alumni gratitude message right below cardTitle
  let gratitudeEndY = titleBoxY + titleBoxH;
  if (!isFounder) {
    const nonFounderGratitude = getAlumniHonorGratitude(alumni);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#FCE7F3';
    ctx.font = '500 23px "Be Vietnam Pro", sans-serif';
    const gLines = wrapLines(ctx, nonFounderGratitude, contentMaxW - 8, 10);
    const gLineH = 33;
    const gStartY = titleBoxY + titleBoxH + 44;
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.55)';
    ctx.shadowBlur = 8;
    gLines.forEach((line, idx) => {
      ctx.fillText(line, contentCenterX, gStartY + idx * gLineH);
    });
    ctx.restore();
    gratitudeEndY = gStartY + (gLines.length - 1) * gLineH + 14;
  }

  // Divider + Time Together (no score, no rank)
  const divY = Math.max(isFounder ? cy + 728 : cy + 1040, gratitudeEndY + 28);
  ctx.strokeStyle = isFounder ? 'rgba(254, 240, 138, 0.55)' : 'rgba(249, 168, 212, 0.48)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(contentX, divY);
  ctx.lineTo(contentX + contentMaxW, divY);
  ctx.stroke();

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = isFounder ? '#FEF08A' : '#F9A8D4';
  ctx.font = '700 22px "Be Vietnam Pro", sans-serif';
  ctx.fillText('THỜI GIAN ĐỒNG HÀNH', contentCenterX, divY + (isFounder ? 48 : 52));

  ctx.fillStyle = isFounder ? '#FFFFFF' : '#FBCFE8';
  ctx.font = `800 ${isFounder ? 46 : 48}px "Bricolage Grotesque", "Be Vietnam Pro", sans-serif`;
  ctx.fillText(
    `${formattedMinutes} phút`,
    contentCenterX,
    divY + (isFounder ? 112 : 118)
  );

  ctx.restore();

  ctx.save();
  drawAsymmetricCardPath(ctx, cx, cy, cw, ch, 190, 36);
  ctx.strokeStyle = isFounder ? 'rgba(254, 240, 138, 0.72)' : 'rgba(249,168,212,0.45)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  drawPrismSparklesCanvas(ctx, PRISM_FG_CARD_STARS, cx, cy, cw, ch, true, 2.45);

  if (isFounder) {
    const gratitude =
      'Trân trọng cảm ơn Chị Lê Thanh Phương Hà - người đã đặt nền móng vững chắc và lặng lẽ sưởi ấm từng khoảnh khắc của dự án suốt những năm qua. Chúng em luôn biết ơn những giá trị tử tế mà chị đã kiến tạo, để mỗi thế hệ Unicorn đi qua đều mang theo một phần ký ức thật đẹp về chị.';
    const msgBoxW = 860;
    const msgBoxX = (W - msgBoxW) / 2;
    const msgBoxY = cy + ch + 46;
    ctx.font = '500 28px "Be Vietnam Pro", sans-serif';
    const gLines = wrapLines(ctx, gratitude, msgBoxW - 64, 8);
    const msgBoxH = gLines.length * 42 + 64;

    ctx.save();
    drawRoundedRect(ctx, msgBoxX, msgBoxY, msgBoxW, msgBoxH, 28);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(249, 168, 212, 0.38)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#FCE7F3';
    ctx.font = '500 28px "Be Vietnam Pro", sans-serif';
    gLines.forEach((line, idx) => {
      ctx.fillText(line, W / 2, msgBoxY + 56 + idx * 42);
    });
  }

  await drawBrandFooter(ctx, '#F9A8D4', `${cardName.toUpperCase()} · ${alumni.cardTitle.toUpperCase()}`);
}

export async function renderAlumniSlidePngBlob(
  alumni: AlumniProfile,
  pageIndex: number,
  options?: SlideExportOptions
): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue with available fonts
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  switch (pageIndex) {
    case 0:
      await renderAlumniPage1Welcome(ctx, alumni);
      break;
    case 1:
      await renderAlumniPage2Prompt(ctx, alumni);
      break;
    case 2:
      await renderAlumniPage3Memories(ctx, alumni, options?.alumniPhotoIndex ?? 0);
      break;
    case 3:
      await renderAlumniPage4TimePoster(ctx, alumni);
      break;
    case 4:
    default:
      await renderAlumniPage5HonorCard(ctx, alumni);
      break;
  }

  applyFilmGrainToCanvas(ctx, W, H, 22);
  return canvasToBlob(canvas);
}
