import React, { useEffect, useRef } from 'react';

export type ThermalVariant =
  | 'selector'
  | 'intro'
  | 'days'
  | 'personality'
  | 'projects'
  | 'pack'
  | 'poster';

export interface ShaderInteraction {
  /** Normalized -1..1 pointer/tilt offset */
  nx: number;
  ny: number;
  /** Transient 0..1 impulse from card flip or foil pack rip burst */
  impulse: number;
}

interface ThermalShaderCanvasProps {
  variant: ThermalVariant;
  interaction?: ShaderInteraction;
  paused?: boolean;
  className?: string;
}

type ThermalCaptureHandler = (
  destCtx: CanvasRenderingContext2D,
  variant: ThermalVariant,
  destWidth: number,
  destHeight: number
) => boolean;

let activeThermalCapture: ThermalCaptureHandler | null = null;

/**
 * Captures the live rendered shader frame directly from ThermalShaderCanvas
 * at 9:16 portrait aspect ratio onto a 2D export canvas.
 */
export function drawLiveThermalBackdrop(
  destCtx: CanvasRenderingContext2D,
  variant: ThermalVariant,
  destWidth: number,
  destHeight: number
): boolean {
  if (!activeThermalCapture) return false;
  try {
    return activeThermalCapture(destCtx, variant, destWidth, destHeight);
  } catch {
    return false;
  }
}

const VARIANT_INDEX: Record<ThermalVariant, number> = {
  selector: 0,
  intro: 1,
  days: 2,
  personality: 3,
  projects: 4,
  pack: 5,
  poster: 6,
};

const VERTEX_SHADER = `
  attribute vec2 a_position;
  varying vec2 v_uv;
  void main() {
    v_uv = a_position * 0.5 + 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;

  varying vec2 v_uv;
  uniform float u_time;
  uniform vec2 u_resolution;
  uniform float u_variant;
  uniform vec2 u_pointer;
  uniform float u_impulse;

  vec2 hash2(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(dot(hash2(i + vec2(0.0, 0.0)), f - vec2(0.0, 0.0)),
          dot(hash2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
      mix(dot(hash2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)),
          dot(hash2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.02;
      a *= 0.5;
    }
    return v;
  }

  // Thermal Camera Spectrum LUT:
  // Charcoal -> Olive -> Coral Red (#F87171) -> Warm Amber (#FBBF24)
  // -> Moss/Lime (#65A30D) -> Cobalt Blue (#3B82F6) -> Luminous Ice-Cyan/White (#E0F2FE)
  vec3 thermalSpectrum(float t) {
    vec3 cCharcoal = vec3(0.078, 0.078, 0.078);
    vec3 cOlive    = vec3(0.16, 0.24, 0.09);
    vec3 cCoral    = vec3(0.973, 0.443, 0.443);
    vec3 cAmber    = vec3(0.984, 0.749, 0.141);
    vec3 cLime     = vec3(0.396, 0.639, 0.051);
    vec3 cCobalt   = vec3(0.231, 0.510, 0.965);
    vec3 cIce      = vec3(0.878, 0.949, 0.996);
    vec3 cCore     = vec3(0.985, 0.995, 1.000);

    float x = clamp(t, 0.0, 1.0);
    vec3 col = cCharcoal;
    col = mix(col, cOlive,  smoothstep(0.02, 0.14, x));
    col = mix(col, cCoral,  smoothstep(0.12, 0.28, x));
    col = mix(col, cAmber,  smoothstep(0.27, 0.42, x));
    col = mix(col, cLime,   smoothstep(0.41, 0.56, x));
    col = mix(col, cCobalt, smoothstep(0.55, 0.74, x));
    col = mix(col, cIce,    smoothstep(0.73, 0.90, x));
    col = mix(col, cCore,   smoothstep(0.89, 1.00, x));
    return col;
  }

  vec3 evalContourField(float potential, float rings, float sharpness) {
    if (potential <= 0.02) return vec3(0.078);
    float phase = potential * rings;
    float wave = 0.5 - 0.5 * cos(phase * 3.14159265);
    float modulated = mix(potential, wave * smoothstep(0.02, 0.35, potential), sharpness);
    return thermalSpectrum(modulated);
  }

  // Slide 3: Flowing Luminous Iridescent Aurora Light Ribbons
  // Electric Violet (#8B5CF6), Cyan (#67E8F9), Magenta (#F9A8D4 / #EC4899)
  vec3 evalAuroraRibbons(vec2 p, vec2 uv, float t, vec2 ptr, float impulse) {
    vec3 base = vec3(0.088, 0.084, 0.135);
    vec2 shift = ptr * 0.14;
    vec2 q = p + shift;

    float n1 = fbm(q * 1.45 + vec2(t * 0.32, -t * 0.18));
    float n2 = fbm(q * 1.85 + vec2(-t * 0.24, t * 0.29) + 3.1);

    // Three intersecting sweeping aurora curtains
    float ribbon1 = exp(-pow((q.y - 0.22 + 0.24 * sin(q.x * 2.3 + t * 0.65 + n1 * 1.6)) * 4.0, 2.0));
    float ribbon2 = exp(-pow((q.y + 0.04 + 0.28 * cos(q.x * 1.9 - t * 0.52 + n2 * 1.8)) * 3.5, 2.0));
    float ribbon3 = exp(-pow((q.y + 0.30 + 0.22 * sin(q.x * 2.8 + t * 0.78 - n1 * 1.4)) * 4.2, 2.0));

    // Vertical & edge aura boosts framing the centered 3D card
    float radial = length(p);
    float halo = exp(-abs(radial - 0.44) * 3.4) * 0.52;

    vec3 cViolet  = vec3(0.640, 0.480, 0.985); // vibrant lavender-violet
    vec3 cCyan    = vec3(0.220, 0.840, 0.945); // luminous lagoon cyan
    vec3 cMagenta = vec3(0.955, 0.420, 0.710); // vibrant pearl rose-magenta

    vec3 col = base;
    col += cViolet  * (ribbon1 * 0.78 + halo * 0.70);
    col += cCyan    * (ribbon2 * 0.72 + ribbon1 * 0.22);
    col += cMagenta * (ribbon3 * 0.72 + halo * 0.40);

    // Reactive flip energy pulse
    float pulseGlow = exp(-radial * 1.9) * impulse * 0.72;
    col += mix(cCyan, cMagenta, 0.5 + 0.5 * sin(t * 3.0)) * pulseGlow;

    // Soft edge vignette keeping vibrant glow
    float vig = smoothstep(1.22, 0.22, length(uv - 0.5));
    return mix(vec3(0.09, 0.09, 0.12), col, 0.55 + 0.45 * vig);
  }

  // Slide 5: Sweeping Prism Light Shafts & Golden-Cyan Rip Burst
  vec3 evalPrismShafts(vec2 p, vec2 uv, float t, vec2 ptr, float burst) {
    vec3 base = vec3(0.085, 0.090, 0.145);
    vec2 center = ptr * 0.08;
    vec2 rel = p - center;
    float r = length(rel);
    float angle = atan(rel.y, rel.x);

    // Vibrant sweeping stage prism shafts circulating behind the foil pack
    float rotSpeed = t * 0.42;
    float shaft1 = pow(max(0.0, sin(angle * 3.0 + rotSpeed + fbm(rel * 2.2) * 1.2)), 3.0);
    float shaft2 = pow(max(0.0, cos(angle * 4.0 - rotSpeed * 1.35 + fbm(rel * 1.7 + 5.0) * 1.1)), 4.0);
    float shaft3 = pow(max(0.0, sin(angle * 2.0 + rotSpeed * 0.7 + 1.4)), 2.0);

    float ringMask = smoothstep(0.08, 0.40, r) * exp(-r * 1.25);

    vec3 cCyan     = vec3(0.404, 0.910, 0.976); // #67E8F9
    vec3 cLavender = vec3(0.769, 0.710, 0.992); // #C4B5FD
    vec3 cRose     = vec3(0.976, 0.659, 0.831); // #F9A8D4
    vec3 cIce      = vec3(0.973, 0.980, 0.988); // #F8FAFC
    vec3 cGold     = vec3(0.984, 0.749, 0.141); // #FBBF24

    vec3 col = base;
    col += cCyan     * shaft1 * ringMask * 0.62;
    col += cLavender * shaft2 * ringMask * 0.64;
    col += cRose     * shaft3 * ringMask * 0.28;

    // Luminous diagonal prism sweep across background
    float sweep = exp(-pow((rel.x * 0.7 + rel.y * 0.7 - sin(t * 0.55) * 0.38) * 3.2, 2.0));
    col += mix(cCyan, cLavender, 0.5 + 0.4 * sin(angle + t)) * sweep * 0.22;

    // Golden-Cyan Light Burst when pack rips open
    float burstCore = exp(-r * 2.6) * burst * 1.35;
    float burstRing = exp(-abs(r - (1.0 - burst) * 0.65) * 7.5) * burst * 0.90;
    vec3 burstCol = mix(cGold, cIce, smoothstep(0.0, 0.45, r));
    col += burstCol * (burstCore + burstRing);

    return col;
  }

  void main() {
    vec2 uv = v_uv;
    float aspect = u_resolution.x / max(u_resolution.y, 1.0);
    vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

    float v = u_variant;
    float t = (v < 0.5) ? u_time * 0.352 : u_time * 0.22;

    vec3 finalCol = vec3(0.078, 0.078, 0.078);

    if (v > 2.5 && v < 3.5) {
      // Slide 3: Iridescent Aurora Light Ribbons
      finalCol = evalAuroraRibbons(p, uv, u_time * 0.65, u_pointer, u_impulse);
    } else if (v > 4.5 && v < 5.5) {
      // Slide 5: Sweeping Prism Light Shafts + Rip Burst
      finalCol = evalPrismShafts(p, uv, u_time * 0.7, u_pointer, u_impulse);
    } else {
      // Domain-warped topographic thermal camera waves
      vec2 warp1 = vec2(
        fbm(p * 1.65 + vec2(t * 0.65, -t * 0.45)),
        fbm(p * 1.65 + vec2(-t * 0.52, t * 0.61) + 4.2)
      );
      vec2 warp2 = vec2(
        fbm(p * 2.4 + warp1 * 1.15 + vec2(-t * 0.35, t * 0.28)),
        fbm(p * 2.4 + warp1 * 1.15 + vec2(t * 0.4, -t * 0.3) + 8.7)
      );
      vec2 wp = p + warp1 * 0.26 + warp2 * 0.11;

      float dTop = length((wp - vec2(-0.16 * aspect, 0.46)) * vec2(0.75, 1.35));
      float dTopRight = length((wp - vec2(0.24 * aspect, 0.43)) * vec2(0.85, 1.25));
      float dBotRight = length((wp - vec2(0.36 * aspect, -0.46)) * vec2(0.82, 1.28));

      if (v < 0.5) {
        // Variant 0 (HomeEntry): Expanded ~45-50% corner coverage with 1.6x fluid motion & subtle breathing pulse,
        // keeping the central headline & input cleanly framed on matte #141414 charcoal + film grain
        vec2 warpDelta = (wp - p) * vec2(0.56, 0.44);
        float breatheTL = 1.0 + 0.055 * sin(u_time * 1.35);
        float breatheBR = 1.0 + 0.055 * cos(u_time * 1.35 + 0.8);

        vec2 qTL = vec2((uv.x + 0.04) / 0.69, (1.02 - uv.y) / 0.43);
        float rTL = length(qTL + warpDelta);
        float envTL = smoothstep(1.25, 0.30, length(qTL));
        float potTL = exp(-rTL * 1.28) * 1.42 * breatheTL * envTL;

        vec2 qBR = vec2((1.04 - uv.x) / 0.71, (uv.y + 0.02) / 0.45);
        float rBR = length(qBR + warpDelta);
        float envBR = smoothstep(1.25, 0.30, length(qBR));
        float potBR = exp(-rBR * 1.28) * 1.42 * breatheBR * envBR;

        finalCol = max(
          evalContourField(potTL, 3.6, 0.72),
          evalContourField(potBR, 3.6, 0.72)
        );
      } else if (v < 1.5) {
        // Variant 1 (Slide 1 Intro): Thermal waves concentrated at TOP edge & behind portrait (uv.y > 0.38)
        // Lower text region transitions cleanly into dark matte #141414
        float dPortraitRing = length((wp - vec2(0.0, 0.22)) * vec2(0.95, 1.35));
        float upperMask = smoothstep(0.26, 0.54, uv.y);
        float potIntro = (exp(-dTop * 2.15) * 1.24 + exp(-dTopRight * 2.35) * 0.98 + exp(-dPortraitRing * 2.55) * 0.95) * upperMask;
        finalCol = evalContourField(potIntro, 3.2, 0.64);
      } else if (v < 2.5) {
        // Variant 2 (Slide 2 Days)
        float dDaysTop = length((wp - vec2(0.0 * aspect, 0.48)) * vec2(0.9, 1.65));
        float dDaysBot = length((wp - vec2(0.28 * aspect, -0.50)) * vec2(0.7, 1.4));
        float potDaysTop = exp(-dDaysTop * 2.95) * 1.35;
        float potDaysBot = exp(-dDaysBot * 2.65) * 1.18;
        finalCol = max(
          evalContourField(potDaysTop, 3.8, 0.72),
          evalContourField(potDaysBot, 2.8, 0.62)
        );
      } else if (v < 4.5) {
        // Variant 4 (Slide 4 Projects)
        float dProjTop = length((wp - vec2(0.02 * aspect, 0.46)) * vec2(0.72, 1.55));
        float dProjBot = length((wp - vec2(-0.35 * aspect, -0.45)) * vec2(0.85, 1.15));
        float potProjTop = exp(-dProjTop * 2.45) * 1.32;
        float potProjBot = exp(-dProjBot * 3.1) * 0.52;
        finalCol = max(
          evalContourField(potProjTop, 3.6, 0.76),
          evalContourField(potProjBot, 2.0, 0.35)
        );
      } else {
        // Variant 6 (Slide 6 Poster)
        float topHalfMask = smoothstep(-0.18, 0.28, uv.y - 0.42);
        float potPoster = (exp(-dTop * 2.15) * 1.22 + exp(-dTopRight * 2.3) * 1.05) * topHalfMask;
        finalCol = evalContourField(potPoster, 3.1, 0.62);
      }
    }

    // Analog micro-dither to prevent banding
    float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.022;
    finalCol = clamp(finalCol + dither, 0.0, 1.0);

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

const TARGET_FRAME_INTERVAL_MS = 1000 / 40; // 40fps cap for cool mobile thermals

function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    window.innerWidth <= 768 ||
    /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
  );
}

export const ThermalShaderCanvas: React.FC<ThermalShaderCanvasProps> = ({
  variant,
  interaction = { nx: 0, ny: 0, impulse: 0 },
  paused = false,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const variantRef = useRef<number>(VARIANT_INDEX[variant]);
  const interactionRef = useRef<ShaderInteraction>(interaction);
  const pausedRef = useRef<boolean>(paused);
  const syncLoopRef = useRef<(() => void) | null>(null);
  const drawOnceRef = useRef<(() => void) | null>(null);
  const smoothedPtrRef = useRef<{ nx: number; ny: number; impulse: number }>({
    nx: 0,
    ny: 0,
    impulse: 0,
  });

  useEffect(() => {
    variantRef.current = VARIANT_INDEX[variant];
    // Immediately reflect variant transition even if paused/reduced-motion
    drawOnceRef.current?.();
  }, [variant]);

  useEffect(() => {
    interactionRef.current = interaction;
  }, [interaction]);

  useEffect(() => {
    pausedRef.current = paused;
    syncLoopRef.current?.();
  }, [paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    });

    if (!gl) return;

    const compileShader = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const timeLoc = gl.getUniformLocation(program, 'u_time');
    const resLoc = gl.getUniformLocation(program, 'u_resolution');
    const varLoc = gl.getUniformLocation(program, 'u_variant');
    const ptrLoc = gl.getUniformLocation(program, 'u_pointer');
    const impLoc = gl.getUniformLocation(program, 'u_impulse');

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastRenderNow = 0;
    let activeElapsedSec = prefersReducedMotion ? 2.5 : 0;
    let lastTickNow = performance.now();

    const resize = () => {
      const maxDpr = isMobileViewport() ? 1.0 : 1.5;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
    };

    const drawFrame = (elapsedSec: number) => {
      const target = interactionRef.current;
      const smooth = smoothedPtrRef.current;
      smooth.nx += (target.nx - smooth.nx) * 0.14;
      smooth.ny += (target.ny - smooth.ny) * 0.14;
      smooth.impulse += (target.impulse - smooth.impulse) * 0.18;

      gl.uniform1f(timeLoc, elapsedSec);
      gl.uniform2f(resLoc, canvas.width, canvas.height);
      gl.uniform1f(varLoc, variantRef.current);
      gl.uniform2f(ptrLoc, smooth.nx, smooth.ny);
      gl.uniform1f(impLoc, smooth.impulse);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    drawOnceRef.current = () => {
      drawFrame(activeElapsedSec);
    };

    resize();
    drawFrame(activeElapsedSec);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    resizeObserver?.observe(canvas);
    window.addEventListener('resize', resize);

    const render = (now: number) => {
      if (document.hidden || pausedRef.current || prefersReducedMotion) {
        rafId = 0;
        return;
      }

      if (lastRenderNow === 0 || now - lastRenderNow >= TARGET_FRAME_INTERVAL_MS) {
        const dt = Math.min(0.1, Math.max(0, (now - lastTickNow) * 0.001));
        activeElapsedSec += dt;
        lastTickNow = now;
        lastRenderNow =
          lastRenderNow === 0
            ? now
            : now - ((now - lastRenderNow) % TARGET_FRAME_INTERVAL_MS);
        drawFrame(activeElapsedSec);
      }

      rafId = requestAnimationFrame(render);
    };

    const syncLoop = () => {
      const shouldRun = !prefersReducedMotion && !document.hidden && !pausedRef.current;
      if (!shouldRun) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        return;
      }
      if (!rafId) {
        lastRenderNow = 0;
        lastTickNow = performance.now();
        rafId = requestAnimationFrame(render);
      }
    };

    syncLoopRef.current = syncLoop;
    activeThermalCapture = (destCtx, targetVariant, destW, destH) => {
      if (gl.isContextLost()) return false;
      const prevW = canvas.width;
      const prevH = canvas.height;
      const capW = isMobileViewport() ? 540 : 720;
      const capH = isMobileViewport() ? 960 : 1280;

      canvas.width = capW;
      canvas.height = capH;
      gl.viewport(0, 0, capW, capH);

      const smooth = smoothedPtrRef.current;
      gl.uniform1f(timeLoc, activeElapsedSec);
      gl.uniform2f(resLoc, capW, capH);
      gl.uniform1f(varLoc, VARIANT_INDEX[targetVariant]);
      gl.uniform2f(ptrLoc, smooth.nx, smooth.ny);
      gl.uniform1f(impLoc, smooth.impulse);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.finish();

      destCtx.drawImage(canvas, 0, 0, capW, capH, 0, 0, destW, destH);

      canvas.width = prevW;
      canvas.height = prevH;
      gl.viewport(0, 0, prevW, prevH);
      drawFrame(activeElapsedSec);
      return true;
    };

    document.addEventListener('visibilitychange', syncLoop);
    syncLoop();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      activeThermalCapture = null;
      syncLoopRef.current = null;
      drawOnceRef.current = null;
      document.removeEventListener('visibilitychange', syncLoop);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', resize);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none bg-[#141414] ${className}`}
    />
  );
};
