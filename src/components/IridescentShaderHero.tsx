import { useEffect, useRef, useState } from 'react';
import type { Verdict } from '../../shared/types.ts';
import { LiquidGlassButton } from './LiquidGlass.tsx';
import { useMotionConfig } from '../hooks/useMotionConfig.ts';

export type HeroMood = 'default' | Verdict;

interface IridescentShaderHeroProps {
  mood: HeroMood;
  riskLevel: number | null;
  onTryExample: () => void;
}

const VERTEX_SHADER = `
  attribute vec2 a_position;
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  uniform vec2 u_resolution;
  uniform float u_time;
  uniform float u_risk;
  uniform vec4 u_mood;

  void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution.xy;
    float aspect = u_resolution.x / max(u_resolution.y, 1.0);
    vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

    float wDef = u_mood.x;
    float wSafe = u_mood.y;
    float wCare = u_mood.z;
    float wScam = u_mood.w;

    float turb = 1.0 * wDef + 0.55 * wSafe + 1.05 * wCare + (1.65 + 0.35 * u_risk) * wScam;
    float t = u_time * 0.22;
    float diag = p.x * 0.85 + p.y * 0.95;

    float wave = diag * (2.9 + 0.45 * wScam - 0.35 * wSafe)
      + sin(p.y * (2.4 + 0.9 * wScam) - t * 1.1) * (0.35 * turb)
      + cos(p.x * (2.1 + 0.8 * wScam) + t * 0.85) * (0.28 * turb)
      + sin(p.x * 4.1 - t * 1.8 + p.y * 3.2) * (0.22 * wScam);

    float phase = fract(wave * 0.32 - t * 0.18);

    vec3 nearBlack = vec3(0.02, 0.025, 0.045);

    // Band 1 palette per mood
    vec3 c1 = vec3(1.0, 0.42, 0.16) * wDef
            + vec3(0.06, 0.28, 0.66) * wSafe
            + vec3(0.95, 0.54, 0.10) * wCare
            + vec3(0.76, 0.08, 0.12) * wScam;

    // Band 2 palette per mood
    vec3 c2 = vec3(1.0, 0.95, 0.86) * wDef
            + vec3(0.68, 0.93, 1.00) * wSafe
            + vec3(1.00, 0.86, 0.48) * wCare
            + vec3(1.00, 0.46, 0.14) * wScam;

    // Band 3 palette per mood
    vec3 c3 = vec3(0.13, 0.83, 0.93) * wDef
            + vec3(0.12, 0.82, 0.94) * wSafe
            + vec3(0.84, 0.46, 0.08) * wCare
            + vec3(0.90, 0.18, 0.11) * wScam;

    // Band 4 palette per mood
    vec3 c4 = vec3(0.15, 0.39, 0.92) * wDef
            + vec3(0.08, 0.46, 0.82) * wSafe
            + vec3(0.36, 0.22, 0.10) * wCare
            + vec3(0.46, 0.05, 0.09) * wScam;

    // Smooth diagonal bands
    float b1 = smoothstep(0.08, 0.22, phase) * (1.0 - smoothstep(0.24, 0.38, phase));
    float b2 = smoothstep(0.23, 0.35, phase) * (1.0 - smoothstep(0.37, 0.49, phase));
    float b3 = smoothstep(0.38, 0.52, phase) * (1.0 - smoothstep(0.54, 0.68, phase));
    float b4 = smoothstep(0.55, 0.70, phase) * (1.0 - smoothstep(0.74, 0.90, phase));

    vec3 col = nearBlack;
    col += c1 * b1 * 0.92;
    col += c2 * b2 * (0.95 - 0.12 * wScam);
    col += c3 * b3 * 0.88;
    col += c4 * b4 * 0.95;

    // Soft steady volumetric glow across bands (no flashing)
    float glow = exp(-abs(sin(wave * 1.4 - t * 0.9)) * 2.4) * (0.28 - 0.04 * wSafe);
    col += mix(c1, c3, uv.x) * glow;

    // Vignette towards deep black edges
    float edge = smoothstep(1.15, 0.25, length(p));
    col = mix(nearBlack, col, 0.45 + 0.55 * edge);

    gl_FragColor = vec4(col, 1.0);
  }
`;

function moodToWeights(mood: HeroMood): [number, number, number, number] {
  switch (mood) {
    case 'likely_safe':
      return [0, 1, 0, 0];
    case 'be_careful':
      return [0, 0, 1, 0];
    case 'likely_scam':
      return [0, 0, 0, 1];
    default:
      return [1, 0, 0, 0];
  }
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function IridescentShaderHero({
  mood,
  riskLevel,
  onTryExample,
}: IridescentShaderHeroProps) {
  const { allowSpatialMotion } = useMotionConfig();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [useFallback, setUseFallback] = useState(false);

  const targetMoodRef = useRef<HeroMood>(mood);
  const targetRiskRef = useRef<number>(
    riskLevel !== null ? Math.max(0, Math.min(1, riskLevel / 100)) : 0.25,
  );

  useEffect(() => {
    targetMoodRef.current = mood;
    targetRiskRef.current =
      riskLevel !== null ? Math.max(0, Math.min(1, riskLevel / 100)) : 0.25;
  }, [mood, riskLevel]);

  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionQuery.matches) {
      setUseFallback(true);
      return;
    }

    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const gl =
      canvas.getContext('webgl', { alpha: false, antialias: true }) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);

    if (!gl) {
      setUseFallback(true);
      return;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      setUseFallback(true);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      setUseFallback(true);
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setUseFallback(true);
      return;
    }

    const positionLoc = gl.getAttribLocation(program, 'a_position');
    const resolutionLoc = gl.getUniformLocation(program, 'u_resolution');
    const timeLoc = gl.getUniformLocation(program, 'u_time');
    const riskLoc = gl.getUniformLocation(program, 'u_risk');
    const moodLoc = gl.getUniformLocation(program, 'u_mood');

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(container.clientWidth * dpr));
      const h = Math.max(1, Math.floor(container.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    let rafId = 0;
    let lastNow = performance.now();
    let phaseTime = 0;
    const currentWeights = moodToWeights(targetMoodRef.current);
    let currentRisk = targetRiskRef.current;

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
      lastNow = now;

      const targetWeights = moodToWeights(targetMoodRef.current);
      const step = dt / 1.5; // ~1.5 second smooth mood transition

      let sum = 0;
      for (let i = 0; i < 4; i++) {
        const diff = targetWeights[i] - currentWeights[i];
        if (Math.abs(diff) <= step) {
          currentWeights[i] = targetWeights[i];
        } else {
          currentWeights[i] += Math.sign(diff) * step;
        }
        sum += currentWeights[i];
      }
      if (sum > 0.0001) {
        for (let i = 0; i < 4; i++) {
          currentWeights[i] /= sum;
        }
      }

      const riskDiff = targetRiskRef.current - currentRisk;
      if (Math.abs(riskDiff) <= step) {
        currentRisk = targetRiskRef.current;
      } else {
        currentRisk += Math.sign(riskDiff) * step;
      }

      const currentSpeed =
        currentWeights[0] * 1.0 +
        currentWeights[1] * 0.45 +
        currentWeights[2] * 0.95 +
        currentWeights[3] * 1.65;

      phaseTime += dt * currentSpeed;

      gl.useProgram(program);
      gl.enableVertexAttribArray(positionLoc);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(resolutionLoc, canvas.width, canvas.height);
      gl.uniform1f(timeLoc, phaseTime);
      gl.uniform1f(riskLoc, currentRisk);
      gl.uniform4f(
        moodLoc,
        currentWeights[0],
        currentWeights[1],
        currentWeights[2],
        currentWeights[3],
      );
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    const handleMotionChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        cancelAnimationFrame(rafId);
        setUseFallback(true);
      }
    };
    motionQuery.addEventListener('change', handleMotionChange);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      motionQuery.removeEventListener('change', handleMotionChange);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  const fallbackMoodClass =
    mood === 'likely_safe'
      ? 'iridescent-fallback-safe'
      : mood === 'be_careful'
        ? 'iridescent-fallback-careful'
        : mood === 'likely_scam'
          ? 'iridescent-fallback-scam'
          : 'iridescent-fallback';

  const frameGlowClass =
    mood === 'likely_safe'
      ? 'shadow-[0_0_52px_-6px_rgba(34,211,238,0.34),0_20px_50px_rgba(2,6,23,0.65)]'
      : mood === 'be_careful'
        ? 'shadow-[0_0_52px_-6px_rgba(251,191,36,0.28),0_20px_50px_rgba(2,6,23,0.65)]'
        : mood === 'likely_scam'
          ? 'shadow-[0_0_52px_-6px_rgba(251,113,133,0.32),0_20px_50px_rgba(2,6,23,0.65)]'
          : 'shadow-[0_0_52px_-6px_rgba(96,165,250,0.34),0_20px_50px_rgba(2,6,23,0.65)]';

  return (
    <div
      className="relative w-full lg:h-full"
      style={{
        perspective: allowSpatialMotion ? '1100px' : undefined,
      }}
    >
      {/* Soft shadow underneath that scales smoothly with the 6s float */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-10 -bottom-5 h-10 rounded-full bg-[#01030d]/90 blur-2xl ${
          allowSpatialMotion ? 'hero-float-shadow' : 'opacity-35'
        }`}
      />

      <div
        ref={containerRef}
        className={`relative min-h-[360px] w-full overflow-hidden rounded-[28px] border border-white/45 ring-1 ring-inset ring-white/15 bg-[#05060a] transition-shadow duration-[1500ms] ease-out motion-reduce:transition-none sm:min-h-[440px] lg:h-full lg:min-h-[500px] ${
          allowSpatialMotion ? 'hero-float-frame' : ''
        } ${frameGlowClass}`}
      >
        {useFallback ? (
          <div
            aria-hidden="true"
            className={`${fallbackMoodClass} absolute inset-0 h-full w-full transition-colors duration-[1500ms]`}
          />
        ) : (
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="absolute inset-0 block h-full w-full"
          />
        )}

        {/* Measured contrast scrim for bottom overlays */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"
        />

        {/* Bottom-left white heading + bottom-right dark liquid-glass button */}
        <div className="absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-end justify-between gap-4 p-6 sm:p-8">
          <p className="max-w-[11ch] text-3xl font-bold leading-[1.08] tracking-tight text-white drop-shadow-sm sm:text-4xl lg:text-[42px]">
            Pause. Check. Stay safe.
          </p>
          <LiquidGlassButton variant="dark" onClick={onTryExample}>
            Try an example
          </LiquidGlassButton>
        </div>
      </div>
    </div>
  );
}
