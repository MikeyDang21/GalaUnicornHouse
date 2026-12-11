import React, { useEffect, useRef } from 'react';

export type ThermalVariant =
  | 'selector'
  | 'globe'
  | 'intro'
  | 'days'
  | 'personality'
  | 'projects'
  | 'teaser20'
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
let activeInteractionSetter: ((interaction: ShaderInteraction) => void) | null = null;

export function updateThermalShaderInteraction(interaction: ShaderInteraction): void {
  activeInteractionSetter?.(interaction);
}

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
  teaser20: 7,
  globe: 8,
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
  uniform float u_fromVariant;
  uniform float u_toVariant;
  uniform float u_mix;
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
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p = rot * p * 2.02;
      a *= 0.5;
    }
    return v;
  }

  // HomeEntry classic thermal camera spectrum LUT
  vec3 thermalSpectrumSelector(float t) {
    vec3 cCharcoal = vec3(0.0784, 0.0784, 0.0784);
    vec3 cOlive    = vec3(0.1600, 0.2400, 0.0900);
    vec3 cCoral    = vec3(0.9725, 0.4431, 0.4431);
    vec3 cAmber    = vec3(0.9843, 0.7490, 0.1412);
    vec3 cLime     = vec3(0.3961, 0.6392, 0.0510);
    vec3 cCobalt   = vec3(0.2314, 0.5098, 0.9647);
    vec3 cIce      = vec3(0.8784, 0.9490, 0.9961);
    vec3 cCore     = vec3(0.9850, 0.9950, 1.0000);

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

  vec3 mix4Spectrum(vec3 c1, vec3 c2, vec3 c3, vec3 c4, float t) {
    float x = clamp(t, 0.0, 1.0);
    vec3 col = vec3(0.0784, 0.0784, 0.0784);
    col = mix(col, c1, smoothstep(0.02, 0.20, x));
    col = mix(col, c2, smoothstep(0.18, 0.45, x));
    col = mix(col, c3, smoothstep(0.43, 0.72, x));
    col = mix(col, c4, smoothstep(0.70, 0.97, x));
    return col;
  }

  vec3 mix5Spectrum(vec3 c1, vec3 c2, vec3 c3, vec3 c4, vec3 c5, float t) {
    float x = clamp(t, 0.0, 1.0);
    vec3 col = vec3(0.0784, 0.0784, 0.0784);
    col = mix(col, c1, smoothstep(0.02, 0.17, x));
    col = mix(col, c2, smoothstep(0.16, 0.37, x));
    col = mix(col, c3, smoothstep(0.35, 0.57, x));
    col = mix(col, c4, smoothstep(0.55, 0.78, x));
    col = mix(col, c5, smoothstep(0.76, 0.98, x));
    return col;
  }

  vec3 evalVariantSpectrum(float vId, float modulated) {
    if (vId < 0.5) {
      // Variant 0: HomeEntry
      return thermalSpectrumSelector(modulated);
    } else if (vId < 1.5) {
      // Variant 1 (Slide 1): Neon Pink #EC4899 -> Thermal Orange #F97316 -> Lime #D9F99D -> Cyan #06B6D4 -> Electric Violet #8B5CF6
      return mix5Spectrum(
        vec3(0.5451, 0.3608, 0.9647), // #8B5CF6
        vec3(0.0235, 0.7137, 0.8314), // #06B6D4
        vec3(0.8510, 0.9765, 0.6157), // #D9F99D
        vec3(0.9765, 0.4510, 0.0863), // #F97316
        vec3(0.9255, 0.2824, 0.6000), // #EC4899
        modulated
      );
    } else if (vId < 2.5) {
      // Variant 2 (Slide 2 - Tropical Sunrise): #6D28D9 -> #F43F5E -> #FB7185 -> #D9F99D
      return mix4Spectrum(
        vec3(0.4275, 0.1569, 0.8510), // #6D28D9
        vec3(0.9569, 0.2471, 0.3686), // #F43F5E
        vec3(0.9843, 0.4431, 0.5216), // #FB7185
        vec3(0.8510, 0.9765, 0.6157), // #D9F99D
        modulated
      );
    } else if (vId < 3.5) {
      // Variant 3 (Slide 3 - Cyber Aurora): #2563EB -> #A855F7 -> #22D3EE -> #34D399
      return mix4Spectrum(
        vec3(0.1451, 0.3882, 0.9216), // #2563EB
        vec3(0.6588, 0.3333, 0.9686), // #A855F7
        vec3(0.1333, 0.8275, 0.9333), // #22D3EE
        vec3(0.2039, 0.8275, 0.6000), // #34D399
        modulated
      );
    } else if (vId < 4.5) {
      // Variant 4 (Slide 4 - Lime & Indigo Energy): #4F46E5 -> #D946EF -> #10B981 -> #BEF264
      return mix4Spectrum(
        vec3(0.3098, 0.2745, 0.8980), // #4F46E5
        vec3(0.8510, 0.2745, 0.9373), // #D946EF
        vec3(0.0627, 0.7255, 0.5059), // #10B981
        vec3(0.7451, 0.9490, 0.3922), // #BEF264
        modulated
      );
    } else if (vId < 5.5) {
      // Variant 5 (Slide 5 - Rose Gold Prism): #7C3AED -> #38BDF8 -> #F472B6 -> #FDE047
      return mix4Spectrum(
        vec3(0.4863, 0.2275, 0.9294), // #7C3AED
        vec3(0.2196, 0.7412, 0.9725), // #38BDF8
        vec3(0.9569, 0.4471, 0.7137), // #F472B6
        vec3(0.9922, 0.8784, 0.2784), // #FDE047
        modulated
      );
    } else if (vId < 6.5) {
      // Variant 6 (Slide 6 - Unicorn Signature): #FF2E93 -> #C084FC -> #2DD4BF -> #D9F99D
      return mix4Spectrum(
        vec3(1.0000, 0.1804, 0.5765), // #FF2E93
        vec3(0.7529, 0.5176, 0.9882), // #C084FC
        vec3(0.1765, 0.8314, 0.7490), // #2DD4BF
        vec3(0.8510, 0.9765, 0.6157), // #D9F99D
        modulated
      );
    } else {
      // Variant 7 (Top 20% Teaser - Electric Sunset Prism): #1D4ED8 -> #EC4899 -> #F59E0B -> #D9F99D
      return mix4Spectrum(
        vec3(0.1137, 0.3059, 0.8471), // #1D4ED8
        vec3(0.9255, 0.2824, 0.6000), // #EC4899
        vec3(0.9608, 0.6196, 0.0431), // #F59E0B
        vec3(0.8510, 0.9765, 0.6157), // #D9F99D
        modulated
      );
    }
  }

  // +1.0 = Top-Left & Bottom-Right (HomeEntry, Slide 1, Slide 3, Slide 5, Top 20% Teaser)
  // -1.0 = Top-Right & Bottom-Left (Slide 2, Slide 4, Slide 6)
  float getCornerSign(float vId) {
    if (vId > 1.5 && vId < 2.5) return -1.0;
    if (vId > 3.5 && vId < 4.5) return -1.0;
    if (vId > 5.5 && vId < 6.5) return -1.0;
    return 1.0;
  }

  float evalWaveScalar(float potential, float rings, float sharpness) {
    if (potential <= 0.02) return 0.0;
    float phase = potential * rings;
    float wave = 0.5 - 0.5 * cos(phase * 3.14159265);
    return mix(potential, wave * smoothstep(0.02, 0.34, potential), sharpness);
  }

  float computeCornerPotential(
    vec2 mPos,
    vec2 mRes,
    vec2 warpDelta,
    float cornerSign,
    float t,
    float impulse
  ) {
    vec2 dA = cornerSign > 0.0
      ? vec2(mPos.x, mRes.y - mPos.y)
      : vec2(mRes.x - mPos.x, mRes.y - mPos.y);
    vec2 dB = cornerSign > 0.0
      ? vec2(mRes.x - mPos.x, mPos.y)
      : vec2(mPos.x, mPos.y);

    // Scaled strictly by Math.min(width, height) so 9:16 portrait corners spread lushly without colliding in center
    vec2 cornerSpan = vec2(0.92, 0.84);
    vec2 qA = (dA + vec2(0.03, 0.02)) / cornerSpan;
    vec2 qB = (dB + vec2(0.03, 0.02)) / cornerSpan;

    float rA = length(qA + warpDelta);
    float rB = length(qB - warpDelta * 0.92);

    float envA = smoothstep(1.24, 0.28, length(qA));
    float envB = smoothstep(1.24, 0.28, length(qB));

    float breatheA = 1.0 + 0.055 * sin(t * 1.35) + impulse * 0.10;
    float breatheB = 1.0 + 0.055 * cos(t * 1.35 + 0.8) + impulse * 0.10;

    float potA = exp(-rA * 1.18) * 1.44 * breatheA * envA;
    float potB = exp(-rB * 1.18) * 1.44 * breatheB * envB;

    float wA = evalWaveScalar(potA, 3.6, 0.72);
    float wB = evalWaveScalar(potB, 3.6, 0.72);
    return max(wA, wB);
  }

  void main() {
    float minRes = max(1.0, min(u_resolution.x, u_resolution.y));
    vec2 mPos = gl_FragCoord.xy / minRes;
    vec2 mRes = u_resolution / minRes;
    vec2 p = mPos - mRes * 0.5;

    float t = u_time * 0.34;
    vec2 ptr = u_pointer * 0.12;

    // Unified domain-warped topographic flow field scaled cleanly to min(width, height)
    vec2 warp1 = vec2(
      fbm(p * 1.45 + vec2(t * 0.58, -t * 0.42) + ptr),
      fbm(p * 1.45 + vec2(-t * 0.46, t * 0.54) + 4.2 - ptr)
    );
    vec2 warp2 = vec2(
      fbm(p * 2.15 + warp1 * 1.12 + vec2(-t * 0.32, t * 0.25)),
      fbm(p * 2.15 + warp1 * 1.12 + vec2(t * 0.36, -t * 0.28) + 8.7)
    );
    vec2 warpDelta = warp1 * 0.26 + warp2 * 0.11;

    float signTo = getCornerSign(u_toVariant);
    float waveTo = u_toVariant > 7.5
      ? 0.0
      : computeCornerPotential(mPos, mRes, warpDelta, signTo, u_time, u_impulse);
    vec3 colTo = (u_toVariant <= 7.5 && waveTo > 0.01)
      ? evalVariantSpectrum(u_toVariant, waveTo)
      : vec3(0.0784, 0.0784, 0.0784);

    vec3 finalCol = colTo;

    if (u_mix < 0.999) {
      float signFrom = getCornerSign(u_fromVariant);
      float waveFrom = u_fromVariant > 7.5
        ? 0.0
        : (abs(signFrom - signTo) < 0.1 && u_toVariant <= 7.5)
          ? waveTo
          : computeCornerPotential(mPos, mRes, warpDelta, signFrom, u_time, u_impulse);
      vec3 colFrom = (u_fromVariant <= 7.5 && waveFrom > 0.01)
        ? evalVariantSpectrum(u_fromVariant, waveFrom)
        : vec3(0.0784, 0.0784, 0.0784);
      finalCol = mix(colFrom, colTo, u_mix);
    }

    // Subtle analog micro-dither to prevent 8-bit banding
    float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.022;
    finalCol = clamp(finalCol + dither, 0.0, 1.0);

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

const TRANSITION_DURATION_MS = 600;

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
  const transitionRef = useRef<{
    fromVariant: number;
    toVariant: number;
    mix: number;
    startNow: number;
  }>({
    fromVariant: VARIANT_INDEX[variant],
    toVariant: VARIANT_INDEX[variant],
    mix: 1,
    startNow: 0,
  });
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
    const nextIdx = VARIANT_INDEX[variant];
    const curr = transitionRef.current;
    if (curr.toVariant === nextIdx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      curr.fromVariant = nextIdx;
      curr.toVariant = nextIdx;
      curr.mix = 1;
      drawOnceRef.current?.();
      return;
    }

    const activeFrom = curr.mix >= 0.45 ? curr.toVariant : curr.fromVariant;
    curr.fromVariant = activeFrom;
    curr.toVariant = nextIdx;
    curr.mix = 0;
    curr.startNow = performance.now();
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

    activeInteractionSetter = (next) => {
      interactionRef.current = next;
    };

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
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
    const fromVarLoc = gl.getUniformLocation(program, 'u_fromVariant');
    const toVarLoc = gl.getUniformLocation(program, 'u_toVariant');
    const mixLoc = gl.getUniformLocation(program, 'u_mix');
    const ptrLoc = gl.getUniformLocation(program, 'u_pointer');
    const impLoc = gl.getUniformLocation(program, 'u_impulse');

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastRenderNow = 0;
    let activeElapsedSec = prefersReducedMotion ? 2.5 : 0;
    let lastTickNow = performance.now();

    const resize = () => {
      const mobile = isMobileViewport();
      // Smooth thermal contours scale cleanly via GPU bilinear filtering at 0.50 DPR on mobile (~75% less fragment shading)
      const maxDpr = mobile ? 0.5 : 1.25;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
    };

    const drawFrame = (elapsedSec: number, nowMs: number) => {
      const target = interactionRef.current;
      const smooth = smoothedPtrRef.current;
      smooth.nx += (target.nx - smooth.nx) * 0.14;
      smooth.ny += (target.ny - smooth.ny) * 0.14;
      smooth.impulse += (target.impulse - smooth.impulse) * 0.18;

      const tr = transitionRef.current;
      if (tr.mix < 1) {
        const raw = Math.min(1, Math.max(0, (nowMs - tr.startNow) / TRANSITION_DURATION_MS));
        tr.mix = raw * raw * (3 - 2 * raw); // smoothstep over 0.6s
        if (raw >= 1) {
          tr.fromVariant = tr.toVariant;
          tr.mix = 1;
        }
      }

      gl.uniform1f(timeLoc, elapsedSec);
      gl.uniform2f(resLoc, canvas.width, canvas.height);
      gl.uniform1f(fromVarLoc, tr.fromVariant);
      gl.uniform1f(toVarLoc, tr.toVariant);
      gl.uniform1f(mixLoc, tr.mix);
      gl.uniform2f(ptrLoc, smooth.nx, smooth.ny);
      gl.uniform1f(impLoc, smooth.impulse);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    drawOnceRef.current = () => {
      drawFrame(activeElapsedSec, performance.now());
    };

    resize();
    drawFrame(activeElapsedSec, performance.now());

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    resizeObserver?.observe(canvas);
    window.addEventListener('resize', resize);

    const render = (now: number) => {
      if (document.hidden || pausedRef.current || prefersReducedMotion) {
        rafId = 0;
        return;
      }

      const mobile = isMobileViewport();
      const isTransitioning = transitionRef.current.mix < 1;
      // 15fps steady / 24fps during transitions on mobile keeps phone cool alongside animated overlay grain
      const frameIntervalMs = mobile
        ? isTransitioning
          ? 1000 / 24
          : 1000 / 15
        : isTransitioning
          ? 1000 / 36
          : 1000 / 30;
      if (lastRenderNow === 0 || now - lastRenderNow >= frameIntervalMs) {
        const dt = Math.min(0.1, Math.max(0, (now - lastTickNow) * 0.001));
        activeElapsedSec += dt;
        lastTickNow = now;
        lastRenderNow =
          lastRenderNow === 0
            ? now
            : now - ((now - lastRenderNow) % frameIntervalMs);
        drawFrame(activeElapsedSec, now);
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
      const targetIdx = VARIANT_INDEX[targetVariant];
      gl.uniform1f(timeLoc, activeElapsedSec);
      gl.uniform2f(resLoc, capW, capH);
      gl.uniform1f(fromVarLoc, targetIdx);
      gl.uniform1f(toVarLoc, targetIdx);
      gl.uniform1f(mixLoc, 1.0);
      gl.uniform2f(ptrLoc, smooth.nx, smooth.ny);
      gl.uniform1f(impLoc, smooth.impulse);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.finish();

      destCtx.drawImage(canvas, 0, 0, capW, capH, 0, 0, destW, destH);

      canvas.width = prevW;
      canvas.height = prevH;
      gl.viewport(0, 0, prevW, prevH);
      drawFrame(activeElapsedSec, performance.now());
      return true;
    };

    document.addEventListener('visibilitychange', syncLoop);
    syncLoop();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      activeThermalCapture = null;
      activeInteractionSetter = null;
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
