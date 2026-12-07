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

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float smoothNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  // Smooth pillowed inner volume contour (very soft transition, never a hard brick edge)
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
      // Top heat-sealed horizontal crimped ridges + gentle edge taper
      float ribs = sin(uv.y * 48.0) * 0.018 + sin(uv.y * 96.0) * 0.004;
      float edgePinch = smoothstep(0.0, 0.06, uv.x) * smoothstep(1.0, 0.94, uv.x);
      float gentleWave = sin(uv.x * 9.0 + uv.y * 1.4) * 0.0025;
      return (0.042 + ribs + gentleWave) * (0.7 + 0.3 * edgePinch);
    }

    // Bottom crimped band: uv.y in [0.0, 0.072]
    float botMask = 1.0 - smoothstep(0.056, 0.082, uv.y);
    float botCrimp = sin(uv.y * 360.0) * 0.019 * botMask;
    float topSeam = exp(-pow((1.0 - uv.y) * 28.0, 2.0)) * -0.020;

    float bodyY = clamp((uv.y - 0.065) / 0.935, 0.0, 1.0);
    float edgeX = sin(clamp(uv.x, 0.0, 1.0) * 3.14159265);
    float edgeY = sin(bodyY * 3.14159265);

    // Smooth continuous 3D cushion pillow dome swelling gently across the entire pouch
    float pillow = pow(max(0.0001, edgeX), 0.46) * pow(max(0.0001, edgeY), 0.40) * 0.32;

    // Ultra-soft subtle fullness from the card inside (wide gradual slope, zero sharp brick bevel)
    vec2 cardSpace = uv - vec2(0.5, 0.53);
    float dCard = sdAsymmetricCard(cardSpace, vec2(0.36, 0.36));
    float softInnerVolume = (1.0 - smoothstep(-0.11, 0.13, dCard)) * 0.024;

    // Delicate elongated corner tension creases (only near the 4 corners, center stays silky smooth)
    float dTL = length((uv - vec2(0.02, 0.98)) * vec2(1.1, 0.9));
    float dTR = length((uv - vec2(0.98, 0.98)) * vec2(1.1, 0.9));
    float dBL = length((uv - vec2(0.02, 0.08)) * vec2(1.1, 0.9));
    float dBR = length((uv - vec2(0.98, 0.08)) * vec2(1.1, 0.9));

    float fTL = smoothstep(0.34, 0.02, dTL) * sin((uv.x * 1.1 + (1.0 - uv.y) * 0.9) * 38.0) * 0.0065;
    float fTR = smoothstep(0.34, 0.02, dTR) * sin(((1.0 - uv.x) * 1.1 + (1.0 - uv.y) * 0.9) * 38.0) * 0.0065;
    float fBL = smoothstep(0.32, 0.02, dBL) * sin((uv.x * 1.1 + uv.y * 0.85) * 34.0) * 0.006;
    float fBR = smoothstep(0.32, 0.02, dBR) * sin(((1.0 - uv.x) * 1.1 + uv.y * 0.85) * 34.0) * 0.006;

    // Smooth curved Mylar tension ripple along left/right edges (no grid noise)
    float edgeRipple =
      (exp(-pow((uv.x - 0.04) * 18.0, 2.0)) + exp(-pow((uv.x - 0.96) * 18.0, 2.0))) *
      sin(uv.y * 22.0 + uv.x * 8.0) * 0.0045;

    // Left & right heat-sealed seam pinch
    float sidePinch =
      (exp(-pow((uv.x - 0.022) * 38.0, 2.0)) + exp(-pow((uv.x - 0.978) * 38.0, 2.0))) * -0.022;

    float bodyMask = smoothstep(0.052, 0.086, uv.y);
    return (pillow + softInnerVolume + fTL + fTR + fBL + fBR + edgeRipple + sidePinch) * bodyMask + botCrimp + topSeam;
  }

  // Liquid Holographic Glare LUT:
  // Bright Silver-Pearl (#F8FAFC) -> Lagoon Cyan (#67E8F9) -> Bright Lavender (#C4B5FD) -> Pearl Rose (#F9A8D4)
  vec3 liquidHoloLUT(float phase) {
    vec3 pearl     = vec3(0.973, 0.980, 0.988); // #F8FAFC
    vec3 lagoon    = vec3(0.404, 0.910, 0.976); // #67E8F9
    vec3 iceCyan   = vec3(0.780, 0.960, 0.992); // soft ice cyan bridge
    vec3 lavender  = vec3(0.769, 0.710, 0.992); // #C4B5FD
    vec3 softRose  = vec3(0.976, 0.659, 0.831); // #F9A8D4

    float p = fract(phase);
    vec3 c = mix(pearl, iceCyan, smoothstep(0.0, 0.20, p));
    c = mix(c, lagoon,   smoothstep(0.18, 0.42, p));
    c = mix(c, lavender, smoothstep(0.40, 0.66, p));
    c = mix(c, softRose, smoothstep(0.64, 0.86, p));
    c = mix(c, pearl,    smoothstep(0.84, 1.00, p));
    return c;
  }

  void main() {
    vec2 uv = v_uv;
    float eps = 0.0035;
    float hC = foilHeight(uv);
    float hR = foilHeight(uv + vec2(eps, 0.0));
    float hU = foilHeight(uv + vec2(0.0, eps));

    vec3 N = normalize(vec3((hC - hR) / eps * 0.52, (hC - hU) / eps * 0.52, 1.0));
    vec3 V = normalize(vec3(u_tilt.x * 0.54, u_tilt.y * 0.46, 1.0));

    vec3 L1 = normalize(vec3(-0.46 + u_tilt.x * 0.72, 0.70 + u_tilt.y * 0.62, 1.08));
    vec3 L2 = normalize(vec3(0.66 - u_tilt.x * 0.45, -0.34, 0.88));

    vec3 H1 = normalize(L1 + V);
    vec3 H2 = normalize(L2 + V);

    float diff = 0.46 + 0.54 * max(dot(N, L1), 0.0);
    float spec1 = pow(max(dot(N, H1), 0.0), 34.0);
    float spec2 = pow(max(dot(N, H2), 0.0), 13.0);
    float bulgeHighlight = pow(max(dot(N, H1), 0.0), 3.0);

    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float phase =
      (1.0 - ndotv) * 2.45
      + uv.x * 0.94
      - uv.y * 0.74
      + N.x * 1.10
      + N.y * 0.72
      + sin(u_time * 0.55 + uv.x * 3.5 - uv.y * 2.0) * 0.08;

    vec3 holo = liquidHoloLUT(phase);
    vec3 baseFoil = mix(vec3(0.83, 0.87, 0.92), holo, 0.84);

    // Soft ambient occlusion along side seams & bottom crimp
    float edgeAO = smoothstep(0.0, 0.075, uv.x) * smoothstep(1.0, 0.925, uv.x);
    float verticalAO = 1.0;
    if (u_mode > 0.5) {
      verticalAO = smoothstep(0.0, 0.032, uv.y) * (0.89 + 0.11 * smoothstep(1.0, 0.94, uv.y));
    }

    // Fine horizontal brushed Mylar grain (ultra-fine, never blocky)
    float brushed = sin(uv.y * 420.0 + sin(uv.x * 14.0) * 1.5) * 0.008;
    float crimpShade = u_mode < 0.5
      ? (0.78 + 0.22 * sin(uv.y * 48.0))
      : mix(1.0, 0.79 + 0.21 * sin(uv.y * 360.0), 1.0 - smoothstep(0.056, 0.082, uv.y));

    vec3 col = baseFoil * (0.72 + 0.32 * diff) * (0.78 + 0.22 * edgeAO) * verticalAO * crimpShade;

    // Bright silky metallic specular highlights
    col += vec3(0.92, 0.97, 1.00) * bulgeHighlight * 0.16;
    col += vec3(0.98, 0.99, 1.00) * spec1 * 0.44;
    col += vec3(0.90, 0.82, 1.00) * spec2 * 0.20;
    col += brushed;

    // Crisp horizontal crease highlight at bottom crimp seam
    if (u_mode > 0.5) {
      float botCrease = exp(-pow((uv.y - 0.072) * 90.0, 2.0));
      col = mix(col, vec3(0.64, 0.91, 0.97), botCrease * 0.46);
    }

    // Filmic soft-clip roll-off: luminous pearl silver without flat white blowout
    col = 1.0 - exp(-max(col, 0.0) * 1.92);

    gl_FragColor = vec4(clamp(col, 0.0, 0.97), 1.0);
  }
`;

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

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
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
    const start = performance.now();
    const smoothTilt = { x: 0, y: 0 };
    let rafId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    const draw = (now: number) => {
      resize();
      const elapsed = prefersReduced ? 1.0 : (now - start) * 0.001;
      smoothTilt.x += (tiltRef.current.x - smoothTilt.x) * 0.14;
      smoothTilt.y += (tiltRef.current.y - smoothTilt.y) * 0.14;

      gl.uniform1f(timeLoc, elapsed);
      gl.uniform2f(tiltLoc, smoothTilt.x, smoothTilt.y);
      gl.uniform1f(modeLoc, mode === 'top-crimp' ? 0.0 : 1.0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      if (!prefersReduced) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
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
