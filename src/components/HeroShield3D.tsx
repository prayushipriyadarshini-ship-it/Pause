import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { HeroMood } from './IridescentShaderHero.tsx';
import { useMotionConfig } from '../hooks/useMotionConfig.ts';

interface HeroShield3DProps {
  mood: HeroMood;
}

const MOOD_HEX: Record<HeroMood, number> = {
  default: 0x38bdf8,
  likely_safe: 0x22d3ee,
  be_careful: 0xfbbf24,
  likely_scam: 0xf43f5e,
};

const MOOD_GLASS_HEX: Record<HeroMood, number> = {
  default: 0x1650ff,
  likely_safe: 0x0ea5e9,
  be_careful: 0xd97706,
  likely_scam: 0xe11d48,
};

function createShieldShape(scale = 1): THREE.Shape {
  const s = new THREE.Shape();
  const w = 1.02 * scale;
  const topY = 1.18 * scale;
  const shoulderY = 0.88 * scale;
  const midY = 0.05 * scale;
  const tipY = -1.24 * scale;

  s.moveTo(0, topY);
  s.bezierCurveTo(w * 0.42, topY * 0.98, w * 0.78, shoulderY + 0.14 * scale, w, shoulderY);
  s.bezierCurveTo(w * 1.02, midY + 0.3 * scale, w * 0.88, -0.58 * scale, 0, tipY);
  s.bezierCurveTo(-w * 0.88, -0.58 * scale, -w * 1.02, midY + 0.3 * scale, -w, shoulderY);
  s.bezierCurveTo(-w * 0.78, shoulderY + 0.14 * scale, -w * 0.42, topY * 0.98, 0, topY);
  return s;
}

function createCheckmarkShape(): THREE.Shape {
  const s = new THREE.Shape();
  // Crisp geometric checkmark centered near (0, 0.02)
  s.moveTo(-0.30, 0.02);
  s.lineTo(-0.21, 0.11);
  s.lineTo(-0.07, -0.04);
  s.lineTo(0.24, 0.27);
  s.lineTo(0.33, 0.18);
  s.lineTo(-0.07, -0.22);
  s.closePath();
  return s;
}

function StaticShieldSvg({ mood }: { mood: HeroMood }) {
  const strokeHex =
    mood === 'likely_scam'
      ? '#FB7185'
      : mood === 'be_careful'
        ? '#FBBF24'
        : mood === 'likely_safe'
          ? '#22D3EE'
          : '#60A5FA';

  const glowRgba =
    mood === 'likely_scam'
      ? 'rgba(244, 63, 94, 0.22)'
      : mood === 'be_careful'
        ? 'rgba(251, 191, 36, 0.18)'
        : 'rgba(56, 189, 248, 0.22)';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-4 right-2 flex h-[280px] w-[240px] items-center justify-center opacity-35 sm:right-6 sm:h-[320px] sm:w-[270px]"
    >
      <svg viewBox="0 0 220 260" className="h-full w-full drop-shadow-2xl">
        <defs>
          <linearGradient id="pauseShieldMetal" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E2E8F0" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#60A5FA" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FB923C" stopOpacity="0.55" />
          </linearGradient>
          <radialGradient id="pauseShieldCore" cx="50%" cy="38%" r="65%">
            <stop offset="0%" stopColor={glowRgba} />
            <stop offset="100%" stopColor="rgba(6, 18, 51, 0.45)" />
          </radialGradient>
        </defs>
        <path
          d="M110 14 C146 26 176 34 196 40 C198 118 178 188 110 246 C42 188 22 118 24 40 C44 34 74 26 110 14 Z"
          fill="url(#pauseShieldCore)"
          stroke="url(#pauseShieldMetal)"
          strokeWidth="5"
        />
        <circle
          cx="110"
          cy="120"
          r="42"
          fill="none"
          stroke={strokeHex}
          strokeWidth="3.5"
          strokeOpacity="0.7"
        />
        <path
          d="M90 121 L104 135 L133 105"
          fill="none"
          stroke={strokeHex}
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function HeroShield3D({ mood }: HeroShield3DProps) {
  const { reducedMotion, parentMode } = useMotionConfig();
  const [isNarrow, setIsNarrow] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const mountRef = useRef<HTMLDivElement>(null);
  const moodRef = useRef<HeroMood>(mood);
  const prevMoodRef = useRef<HeroMood>(mood);
  const scamPulseTriggerRef = useRef<number>(0);

  useEffect(() => {
    moodRef.current = mood;
    if (mood === 'likely_scam' && prevMoodRef.current !== 'likely_scam') {
      scamPulseTriggerRef.current = 1;
    }
    prevMoodRef.current = mood;
  }, [mood]);

  useEffect(() => {
    const updateWidth = () => {
      setIsNarrow(window.innerWidth < 768);
    };
    updateWidth();
    window.addEventListener('resize', updateWidth, { passive: true });
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  const showFallback = reducedMotion || parentMode || isNarrow || webglFailed;

  useEffect(() => {
    if (showFallback) return;
    const mount = mountRef.current;
    if (!mount) return;

    // Software WebGL guard (Three.js skill pattern)
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl =
          (probe.getContext('webgl2') as WebGL2RenderingContext | null) ||
          (probe.getContext('webgl') as WebGLRenderingContext | null);
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const isLowPower =
      isSoftwareGl ||
      (navigator.hardwareConcurrency || 8) <= 4 ||
      ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5),
    );

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.pointerEvents = 'none';
    mount.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
    camera.position.set(0, 0.05, 5.4);

    // Studio environment reflection for high-metalness chrome & glossy glass
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    // Two primary point lights (blue & orange to match shader) + hemisphere fill + mood accent light
    const hemiLight = new THREE.HemisphereLight(0x9ec5ff, 0x07122e, 0.55);
    scene.add(hemiLight);

    const bluePointLight = new THREE.PointLight(0x2563ff, 7.5, 22, 1.5);
    bluePointLight.position.set(-2.6, 1.9, 3.2);
    scene.add(bluePointLight);

    const orangePointLight = new THREE.PointLight(0xff6b2b, 6.2, 22, 1.5);
    orangePointLight.position.set(2.8, -1.4, 2.8);
    scene.add(orangePointLight);

    const moodAccentLight = new THREE.PointLight(
      MOOD_HEX[moodRef.current],
      3.4,
      14,
      1.5,
    );
    moodAccentLight.position.set(0.2, 0.3, 2.4);
    scene.add(moodAccentLight);

    // Composite 3D Glass-and-Metal Shield Group
    const shieldGroup = new THREE.Group();
    scene.add(shieldGroup);

    // 1. Metallic Outer Shield Chassis
    const outerShape = createShieldShape(1.0);
    const outerGeo = new THREE.ExtrudeGeometry(outerShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.075,
      bevelSize: 0.065,
      bevelSegments: 4,
      curveSegments: 24,
    });
    outerGeo.center();

    const metalMat = new THREE.MeshPhysicalMaterial({
      color: 0xa4c0eb,
      metalness: 0.94,
      roughness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.45,
    });
    const outerMesh = new THREE.Mesh(outerGeo, metalMat);
    shieldGroup.add(outerMesh);

    // 2. Inner Bevel Trim Rim
    const trimOuter = createShieldShape(0.9);
    const trimInner = createShieldShape(0.83);
    trimOuter.holes.push(trimInner);
    const trimGeo = new THREE.ExtrudeGeometry(trimOuter, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 20,
    });
    trimGeo.center();
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      metalness: 0.92,
      roughness: 0.22,
      envMapIntensity: 1.35,
    });
    const trimMesh = new THREE.Mesh(trimGeo, trimMat);
    trimMesh.position.z = 0.16;
    shieldGroup.add(trimMesh);

    // 3. Glossy Glass Core
    const glassShape = createShieldShape(0.83);
    const glassGeo = new THREE.ExtrudeGeometry(glassShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 3,
      curveSegments: 22,
    });
    glassGeo.center();

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0c1e4a,
      metalness: 0.12,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.65,
      transparent: true,
      opacity: isSoftwareGl ? 0.62 : 0.84,
      ior: 1.52,
      thickness: 0.7,
      attenuationColor: new THREE.Color(MOOD_GLASS_HEX[moodRef.current]),
      attenuationDistance: 1.4,
      emissive: new THREE.Color(MOOD_GLASS_HEX[moodRef.current]),
      emissiveIntensity: 0.22,
      envMapIntensity: 1.35,
    });
    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    glassMesh.position.z = 0.10;
    shieldGroup.add(glassMesh);

    // 4. Glowing Check Mark + Emblem Crest Ring
    const crestRingGeo = new THREE.TorusGeometry(0.46, 0.032, 16, 48);
    const emblemMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      metalness: 0.3,
      roughness: 0.16,
      emissive: new THREE.Color(MOOD_HEX[moodRef.current]),
      emissiveIntensity: 1.15,
    });
    const crestRingMesh = new THREE.Mesh(crestRingGeo, emblemMat);
    crestRingMesh.position.set(0, 0.04, 0.26);
    shieldGroup.add(crestRingMesh);

    const checkGeo = new THREE.ExtrudeGeometry(createCheckmarkShape(), {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    checkGeo.center();
    const checkMesh = new THREE.Mesh(checkGeo, emblemMat);
    checkMesh.position.set(0, 0.04, 0.27);
    shieldGroup.add(checkMesh);

    // 5. Likely-Scam Pulse & Fracture Ring (quiet unless likely_scam activates)
    const pulseRingGeo = new THREE.TorusGeometry(1.38, 0.025, 12, 64);
    const pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const pulseRingMesh = new THREE.Mesh(pulseRingGeo, pulseRingMat);
    pulseRingMesh.position.z = -0.08;
    shieldGroup.add(pulseRingMesh);

    const fractureGeo = new THREE.TorusGeometry(1.48, 0.02, 8, 12, Math.PI * 0.22);
    const fractureMat = new THREE.MeshBasicMaterial({
      color: 0xfb7185,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const fractures: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(fractureGeo, fractureMat);
      f.rotation.z = i * (Math.PI / 2) + 0.35;
      f.position.z = -0.06;
      shieldGroup.add(f);
      fractures.push(f);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Sizing
    const syncSize = () => {
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    syncSize();
    const resizeObs = new ResizeObserver(syncSize);
    resizeObs.observe(mount);

    // Pointer tracking
    const pointer = { tx: 0, ty: 0 };
    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      pointer.tx = ((e.clientX / w) - 0.5) * 2;
      pointer.ty = ((e.clientY / h) - 0.5) * 2;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    // Pre-allocated math helpers outside render loop
    const currentEmblemColor = new THREE.Color(MOOD_HEX[moodRef.current]);
    const targetEmblemColor = new THREE.Color(MOOD_HEX[moodRef.current]);
    const currentGlassColor = new THREE.Color(MOOD_GLASS_HEX[moodRef.current]);
    const targetGlassColor = new THREE.Color(MOOD_GLASS_HEX[moodRef.current]);

    let scamFactor = moodRef.current === 'likely_scam' ? 1 : 0;
    let ringPulse = 0; // 0 = idle, >0 active expanding pulse

    let disposed = false;
    let rafId = 0;
    let lastNow = performance.now();
    let lastRenderNow = lastNow;
    let elapsed = 0;

    const afterDraw = (cb: () => void) => {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed || document.hidden) return;
            const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
            if (status === gl.UNSIGNALED) {
              rafId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              rafId = window.setTimeout(cb, 80);
            }
          };
          rafId = window.setTimeout(poll, 5);
          return;
        }
      } catch {
        // Fallback below
      }
      rafId = window.setTimeout(cb, 80);
    };

    const tick = () => {
      if (disposed || document.hidden) return;

      const now = performance.now();
      if (isLowPower && !isSoftwareGl && now - lastRenderNow < 33.3) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
      lastNow = now;
      lastRenderNow = now;
      elapsed += dt;

      const activeMood = moodRef.current;
      targetEmblemColor.setHex(MOOD_HEX[activeMood]);
      targetGlassColor.setHex(MOOD_GLASS_HEX[activeMood]);

      // Smooth ~1.5s color transition (exponential decay lambda=2.2)
      const colorStep = 1 - Math.exp(-2.2 * dt);
      currentEmblemColor.lerp(targetEmblemColor, colorStep);
      currentGlassColor.lerp(targetGlassColor, colorStep);

      emblemMat.emissive.copy(currentEmblemColor);
      moodAccentLight.color.copy(currentEmblemColor);
      glassMat.emissive.copy(currentGlassColor);
      glassMat.attenuationColor.copy(currentGlassColor);

      // Smoothly ramp scam alert factor over ~1.5s
      const targetScam = activeMood === 'likely_scam' ? 1 : 0;
      scamFactor = THREE.MathUtils.damp(scamFactor, targetScam, 2.2, dt);

      // Trigger expanding crack/pulse ring once on likely_scam arrival (no flashing)
      if (scamPulseTriggerRef.current > 0) {
        scamPulseTriggerRef.current = 0;
        ringPulse = 0.001;
      }
      if (ringPulse > 0) {
        ringPulse += dt * 0.72;
        if (ringPulse >= 1) {
          ringPulse = 0;
          pulseRingMat.opacity = 0;
          fractureMat.opacity = 0;
        } else {
          const easeOut = 1 - Math.pow(1 - ringPulse, 3);
          const ringScale = 1 + easeOut * 0.55;
          const alpha = Math.sin(ringPulse * Math.PI) * 0.65;
          pulseRingMesh.scale.setScalar(ringScale);
          pulseRingMat.opacity = alpha;
          fractureMat.opacity = alpha * 0.85;
          fractures.forEach((f, idx) => {
            f.scale.setScalar(1 + easeOut * (0.45 + idx * 0.08));
          });
        }
      }

      // Gentle slow sway + pointer tilt + faster subtle shake for likely_scam
      const baseYaw = Math.sin(elapsed * 0.45) * 0.24 + pointer.tx * 0.24;
      const basePitch = Math.cos(elapsed * 0.36) * 0.08 - pointer.ty * 0.16;
      const shakeYaw = Math.sin(elapsed * 12) * 0.055 * scamFactor;
      const shakeRoll = Math.cos(elapsed * 10) * 0.035 * scamFactor;
      const shakeX = Math.sin(elapsed * 14) * 0.03 * scamFactor;

      shieldGroup.rotation.y = THREE.MathUtils.damp(
        shieldGroup.rotation.y,
        baseYaw + shakeYaw,
        5.5,
        dt,
      );
      shieldGroup.rotation.x = THREE.MathUtils.damp(
        shieldGroup.rotation.x,
        basePitch,
        5.5,
        dt,
      );
      shieldGroup.rotation.z = THREE.MathUtils.damp(
        shieldGroup.rotation.z,
        shakeRoll,
        6.5,
        dt,
      );
      shieldGroup.position.x = THREE.MathUtils.damp(
        shieldGroup.position.x,
        shakeX,
        8.0,
        dt,
      );
      shieldGroup.position.y = Math.sin(elapsed * 0.9) * 0.06;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId);
        window.clearTimeout(rafId);
      } else if (!disposed) {
        lastNow = performance.now();
        lastRenderNow = lastNow;
        cancelAnimationFrame(rafId);
        window.clearTimeout(rafId);
        rafId = requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    if (!document.hidden) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(rafId);
      resizeObs.disconnect();
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('visibilitychange', handleVisibility);

      // Dispose all geometries, materials, and environment resources
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material.dispose();
          }
        }
      });
      roomEnv.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material.dispose();
          }
        }
      });
      envRT.dispose();
      renderer.dispose();
      if (canvas.parentNode === mount) {
        mount.removeChild(canvas);
      }
    };
  }, [showFallback]);

  if (showFallback) {
    return <StaticShieldSvg mood={mood} />;
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="pointer-events-none absolute -top-6 -right-4 z-0 h-[340px] w-[300px] opacity-65 sm:right-2 sm:h-[380px] sm:w-[340px] lg:-right-6 lg:h-[420px] lg:w-[360px]"
    />
  );
}
