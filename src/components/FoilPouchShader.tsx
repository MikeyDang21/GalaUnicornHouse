import React, { useEffect, useRef } from 'react';

interface FoilPouchShaderProps {
  mode: 'top-crimp' | 'pouch-body';
  tiltX: number; // -1..1
  tiltY: number; // -1..1
  className?: string;
}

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
  uniform vec2 u_tilt;
  uniform float u_mode; // 0.0 = top-crimp, 1.0 = pouch-body (includes bottom crimp)

  float sdAsymmetricCard(vec2 p, vec2 b) {
    vec2 r = vec2(0.06, 0.06);
    if (p.x < 0.0 && p.y > 0.0) {
      r = vec2(0.20, 0.20);
    }
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r.x;
  }

  float foilHeight(vec2 uv) {
    if (u_mode < 0.5) {
      // Top heat-sealed horizontal crimped ribs catching prismatic cyan & magenta streaks
      float ribs = sin(uv.y * 56.0) * 0.017 + sin(uv.y * 112.0) * 0.004;
      float edgePinch = smoothstep(0.0, 0.06, uv.x) * smoothstep(1.0, 0.94, uv.x);
      float sheenWave = sin(uv.x * 5.2 + uv.y * 1.6) * 0.0045;
      return (0.036 + ribs + sheenWave) * (0.76 + 0.24 * edgePinch);
    }

    // Bottom crimped band: uv.y in [0.0, 0.072]
    float botMask = 1.0 - smoothstep(0.056, 0.078, uv.y);
    float botCrimp = sin(uv.y * 390.0) * 0.016 * botMask;
    float topSeam = exp(-pow((1.0 - uv.y) * 32.0, 2.0)) * -0.016;

    float bodyY = clamp((uv.y - 0.068) / 0.932, 0.0, 1.0);
    float edgeX = sin(clamp(uv.x, 0.0, 1.0) * 3.14159265);
    float edgeY = sin(bodyY * 3.14159265);

    // Smooth pillowy dome across the pouch
    float pillow = pow(max(0.0001, edgeX), 0.44) * pow(max(0.0001, edgeY), 0.38) * 0.24;

    // Gentle contour from card inside
    vec2 cardSpace = uv - vec2(0.5, 0.53);
    float dCard = sdAsymmetricCard(cardSpace, vec2(0.36, 0.36));
    float softInnerVolume = (1.0 - smoothstep(-0.12, 0.14, dCard)) * 0.016;

    // Organic diagonal Mylar foil tension folds sweeping through the body (creates Spotify-style curved rainbow bands)
    float fold1 = exp(-pow((uv.x * 0.72 + (1.0 - uv.y) * 0.68 - 0.52) * 5.5, 2.0)) * 0.016;
    float fold2 = exp(-pow(((1.0 - uv.x) * 0.62 + uv.y * 0.78 - 0.62) * 6.0, 2.0)) * 0.013;
    float fold3 = sin(uv.x * 5.2 - uv.y * 4.4 + sin(uv.y * 6.0) * 0.5) * 0.0065;

    // Vertical side-seam folds on left & right
    float leftFold = exp(-pow((uv.x - 0.044) * 32.0, 2.0)) * -0.018;
    float rightFold = exp(-pow((uv.x - 0.956) * 32.0, 2.0)) * -0.016;

    // Soft corner tension creases
    float cornerTL = exp(-length((uv - vec2(0.04, 0.96)) * 3.2)) * sin((uv.x + (1.0 - uv.y)) * 32.0) * 0.005;
    float cornerBL = exp(-length((uv - vec2(0.05, 0.10)) * 3.0)) * sin((uv.x + uv.y) * 30.0) * 0.005;

    float bodyMask = smoothstep(0.055, 0.084, uv.y);
    return (pillow + softInnerVolume + fold1 + fold2 + fold3 + leftFold + rightFold + cornerTL + cornerBL) * bodyMask + botCrimp + topSeam;
  }

  // Spotify Wrapped 2026 Holographic Foil Prism Spectrum:
  // Silky Silver-Ice -> Vivid Cyan -> Mint Aqua -> Champagne Peach -> Iridescent Orchid-Magenta -> Periwinkle Lavender
  vec3 prismHoloLUT(float phase) {
    vec3 iceSilver = vec3(0.895, 0.925, 0.960);
    vec3 vividCyan = vec3(0.320, 0.890, 0.955);
    vec3 mintAqua  = vec3(0.450, 0.935, 0.820);
    vec3 champagne = vec3(0.975, 0.875, 0.700);
    vec3 orchid    = vec3(0.955, 0.585, 0.875);
    vec3 lavender  = vec3(0.705, 0.655, 0.985);

    float p = fract(phase);
    vec3 c = mix(iceSilver, vividCyan, smoothstep(0.00, 0.17, p));
    c = mix(c, mintAqua,  smoothstep(0.16, 0.34, p));
    c = mix(c, champagne, smoothstep(0.33, 0.50, p));
    c = mix(c, orchid,    smoothstep(0.49, 0.68, p));
    c = mix(c, lavender,  smoothstep(0.67, 0.85, p));
    c = mix(c, iceSilver, smoothstep(0.84, 1.00, p));
    return c;
  }

  void main() {
    vec2 uv = v_uv;
    float eps = 0.0035;
    float hC = foilHeight(uv);
    float hR = foilHeight(uv + vec2(eps, 0.0));
    float hU = foilHeight(uv + vec2(0.0, eps));

    vec3 N = normalize(vec3((hC - hR) / eps * 0.48, (hC - hU) / eps * 0.48, 1.0));
    vec3 V = normalize(vec3(u_tilt.x * 0.52, u_tilt.y * 0.44, 1.0));

    // Focused key specular highlight (top-left ridge) + soft studio fill so center stays rainbow-rich
    vec3 L1 = normalize(vec3(-0.52 + u_tilt.x * 0.65, 0.74 + u_tilt.y * 0.55, 1.05));
    vec3 L2 = normalize(vec3(0.60 - u_tilt.x * 0.40, -0.28, 0.95));

    vec3 H1 = normalize(L1 + V);
    vec3 H2 = normalize(L2 + V);

    float diff = 0.76 + 0.22 * max(dot(N, L1), 0.0);
    // Tight specular exponent so only crisp foil ridges flash white instead of washing out the whole center
    float spec1 = pow(max(dot(N, H1), 0.0), 38.0);
    float spec2 = pow(max(dot(N, H2), 0.0), 16.0);

    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float phase =
      (1.0 - ndotv) * 2.25
      + uv.x * 1.38
      - uv.y * 1.08
      + N.x * 1.95
      + N.y * 1.35
      + sin(uv.x * 4.5 + uv.y * 3.5 + u_time * 0.45) * 0.14;

    vec3 holo = prismHoloLUT(phase);
    // Rich prismatic foil saturation balanced with bright silver base
    vec3 baseFoil = mix(vec3(0.84, 0.87, 0.92), holo, 0.92);

    // Subtle soft edge shading on side seams & bottom crimp
    float edgeAO = 0.82 + 0.18 * smoothstep(0.0, 0.065, uv.x) * smoothstep(1.0, 0.935, uv.x);
    float verticalAO = 1.0;
    if (u_mode > 0.5) {
      verticalAO = 0.88 + 0.12 * smoothstep(0.0, 0.035, uv.y);
    }

    // Crisp metallic crimp ridges
    float crimpShade = u_mode < 0.5
      ? (0.82 + 0.18 * sin(uv.y * 56.0))
      : mix(1.0, 0.82 + 0.18 * sin(uv.y * 390.0), 1.0 - smoothstep(0.056, 0.078, uv.y));

    float microBrush = sin(uv.y * 440.0 + sin(uv.x * 12.0) * 1.4) * 0.006;

    vec3 col = baseFoil * diff * edgeAO * verticalAO * crimpShade;

    // Upper-left bright studio corner glint matching reference screenshot without blowing out center
    float cornerGlint = exp(-length((uv - vec2(0.18, 0.88)) * vec2(2.4, 3.0)));
    col += vec3(0.98, 0.99, 1.00) * cornerGlint * (u_mode < 0.5 ? 0.14 : 0.11);

    // Crisp narrow specular highlights along folds & ridges
    col += vec3(1.00, 1.00, 1.00) * spec1 * 0.24;
    col += vec3(0.98, 0.85, 1.00) * spec2 * 0.11;
    col += microBrush;

    // Subtle luminous crease highlights at bottom crimp & left vertical seam
    if (u_mode > 0.5) {
      float botCrease = exp(-pow((uv.y - 0.073) * 110.0, 2.0));
      float leftRim = exp(-pow((uv.x - 0.048) * 52.0, 2.0));
      col = mix(col, vec3(0.75, 0.96, 1.00), botCrease * 0.45);
      col = mix(col, vec3(0.95, 0.98, 1.00), leftRim * 0.25);
    }

    // Soft shoulder roll-off above 0.82 preserves vibrant cyan/pink/lavender hues instead of clipping to flat white
    vec3 excess = max(col - vec3(0.82), vec3(0.0));
    col = min(col, vec3(0.82)) + excess / (vec3(1.0) + excess * 1.8);
    col = clamp(col, vec3(0.64, 0.68, 0.74), vec3(0.965, 0.975, 0.985));

    gl_FragColor = vec4(col, 1.0);
  }
`;

function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    window.innerWidth <= 768 ||
    /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
  );
}

export const FoilPouchShader: React.FC<FoilPouchShaderProps> = ({
  mode,
  tiltX,
  tiltY,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tiltRef = useRef({ x: tiltX, y: tiltY });

  useEffect(() => {
    tiltRef.current = { x: tiltX, y: tiltY };
  }, [tiltX, tiltY]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const mobile = isMobileViewport();
    const frameIntervalMs = mobile ? 1000 / 20 : 1000 / 32;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: !mobile,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'low-power',
    });
    if (!gl) return;

    const compile = (type: number, source: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        gl.deleteShader(s);
        return null;
      }
      return s;
    };

    const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(prog, 'a_position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const timeLoc = gl.getUniformLocation(prog, 'u_time');
    const tiltLoc = gl.getUniformLocation(prog, 'u_tilt');
    const modeLoc = gl.getUniformLocation(prog, 'u_mode');

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const smoothTilt = { x: 0, y: 0 };
    let rafId = 0;
    let lastRenderNow = 0;
    let elapsedSec = prefersReduced ? 1.0 : 0;
    let lastTickNow = performance.now();

    const resize = () => {
      const maxDpr = isMobileViewport() ? 0.85 : 1.25;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    const drawFrame = (sec: number) => {
      smoothTilt.x += (tiltRef.current.x - smoothTilt.x) * 0.14;
      smoothTilt.y += (tiltRef.current.y - smoothTilt.y) * 0.14;

      gl.uniform1f(timeLoc, sec);
      gl.uniform2f(tiltLoc, smoothTilt.x, smoothTilt.y);
      gl.uniform1f(modeLoc, mode === 'top-crimp' ? 0.0 : 1.0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    resize();
    drawFrame(elapsedSec);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    resizeObserver?.observe(canvas);
    window.addEventListener('resize', resize);

    const tick = (now: number) => {
      if (document.hidden || prefersReduced) {
        rafId = 0;
        return;
      }
      if (lastRenderNow === 0 || now - lastRenderNow >= frameIntervalMs) {
        const dt = Math.min(0.1, Math.max(0, (now - lastTickNow) * 0.001));
        elapsedSec += dt;
        lastTickNow = now;
        lastRenderNow =
          lastRenderNow === 0
            ? now
            : now - ((now - lastRenderNow) % frameIntervalMs);
        drawFrame(elapsedSec);
      }
      rafId = requestAnimationFrame(tick);
    };

    const syncLoop = () => {
      const shouldRun = !prefersReduced && !document.hidden;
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
        rafId = requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', syncLoop);
    syncLoop();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', syncLoop);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', resize);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [mode]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none block h-full w-full ${className}`}
    />
  );
};
