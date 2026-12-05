import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMotionConfig } from '../hooks/useMotionConfig.ts';

export type LiquidGlassVariant = 'default' | 'blue' | 'dark' | 'active';

const VARIANT_CLASS: Record<LiquidGlassVariant, string> = {
  default: '',
  blue: 'liquid-glass-blue',
  dark: 'liquid-glass-dark',
  active: 'liquid-glass-active',
};

export function LiquidGlassSvgFilter() {
  return (
    <svg
      className="pointer-events-none fixed h-0 w-0 opacity-0"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <filter
          id="liquid-glass-refraction"
          x="-10%"
          y="-10%"
          width="120%"
          height="120%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.012 0.018"
            numOctaves="2"
            seed="7"
            result="noise"
          />
          <feGaussianBlur in="noise" stdDeviation="2.5" result="smoothNoise" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="smoothNoise"
            scale="7"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}

interface RippleItem {
  id: number;
  x: number;
  y: number;
}

function useLiquidInteractions<T extends HTMLElement>(
  allowSpatialMotion: boolean,
  allowRichMotion: boolean,
  disabled?: boolean,
) {
  const [ripples, setRipples] = useState<RippleItem[]>([]);
  const rippleIdRef = useRef(0);
  const rafRef = useRef(0);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<T>) => {
      if (disabled) return;
      const target = e.currentTarget;
      const rect = target.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      target.style.setProperty('--pointer-x', `${x}px`);
      target.style.setProperty('--pointer-y', `${y}px`);
      target.style.setProperty('--pointer-active', '1');

      if (!allowSpatialMotion || e.pointerType === 'touch') return;

      const normX = (x / rect.width - 0.5) * 2;
      const normY = (y / rect.height - 0.5) * 2;

      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        target.style.setProperty('--mag-x', `${(normX * 4).toFixed(1)}px`);
        target.style.setProperty('--mag-y', `${(normY * 3.5).toFixed(1)}px`);
      });
    },
    [allowSpatialMotion, disabled],
  );

  const handlePointerLeave = useCallback((e: React.PointerEvent<T>) => {
    const target = e.currentTarget;
    target.style.setProperty('--pointer-active', '0');
    target.style.setProperty('--mag-x', '0px');
    target.style.setProperty('--mag-y', '0px');
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<T>) => {
      if (disabled || !allowRichMotion) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
      const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
      const id = ++rippleIdRef.current;

      setRipples((prev) => [...prev.slice(-2), { id, x, y }]);
      setTimeout(() => {
        setRipples((prev) => prev.filter((item) => item.id !== id));
      }, 600);
    },
    [allowRichMotion, disabled],
  );

  return { ripples, handlePointerMove, handlePointerLeave, handlePointerDown };
}

interface LiquidGlassButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: LiquidGlassVariant;
  glowSweep?: boolean;
  children: React.ReactNode;
}

export function LiquidGlassButton({
  variant = 'default',
  glowSweep = false,
  className = '',
  children,
  onPointerMove,
  onPointerLeave,
  onPointerDown,
  disabled,
  type = 'button',
  ...props
}: LiquidGlassButtonProps) {
  const { allowSpatialMotion, allowRichMotion } = useMotionConfig();
  const { ripples, handlePointerMove, handlePointerLeave, handlePointerDown } =
    useLiquidInteractions<HTMLButtonElement>(
      allowSpatialMotion,
      allowRichMotion,
      disabled,
    );

  return (
    <button
      type={type}
      disabled={disabled}
      onPointerMove={(e) => {
        handlePointerMove(e);
        onPointerMove?.(e);
      }}
      onPointerLeave={(e) => {
        handlePointerLeave(e);
        onPointerLeave?.(e);
      }}
      onPointerDown={(e) => {
        handlePointerDown(e);
        onPointerDown?.(e);
      }}
      className={`liquid-glass inline-flex min-h-[56px] cursor-pointer items-center justify-center gap-2.5 px-6 text-[17px] font-semibold text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#02040C] disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLASS[variant]} ${className}`}
      {...props}
    >
      <span className="liquid-glass-refract" aria-hidden="true" />
      {glowSweep && allowRichMotion && !disabled && (
        <span className="check-now-border-sweep" aria-hidden="true" />
      )}
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          className="liquid-glass-ripple"
          style={{ left: `${r.x}px`, top: `${r.y}px` }}
        />
      ))}
      <span className="relative z-10 inline-flex items-center justify-center gap-2">
        {children}
      </span>
    </button>
  );
}

interface LiquidGlassLinkProps
  extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  variant?: LiquidGlassVariant;
  children: React.ReactNode;
}

export function LiquidGlassLink({
  variant = 'default',
  className = '',
  children,
  onPointerMove,
  onPointerLeave,
  onPointerDown,
  ...props
}: LiquidGlassLinkProps) {
  const { allowSpatialMotion, allowRichMotion } = useMotionConfig();
  const { ripples, handlePointerMove, handlePointerLeave, handlePointerDown } =
    useLiquidInteractions<HTMLAnchorElement>(
      allowSpatialMotion,
      allowRichMotion,
      false,
    );

  return (
    <a
      onPointerMove={(e) => {
        handlePointerMove(e);
        onPointerMove?.(e);
      }}
      onPointerLeave={(e) => {
        handlePointerLeave(e);
        onPointerLeave?.(e);
      }}
      onPointerDown={(e) => {
        handlePointerDown(e);
        onPointerDown?.(e);
      }}
      className={`liquid-glass inline-flex min-h-[56px] cursor-pointer items-center justify-center gap-2.5 px-6 text-[17px] font-semibold text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#02040C] ${VARIANT_CLASS[variant]} ${className}`}
      {...props}
    >
      <span className="liquid-glass-refract" aria-hidden="true" />
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          className="liquid-glass-ripple"
          style={{ left: `${r.x}px`, top: `${r.y}px` }}
        />
      ))}
      <span className="relative z-10 inline-flex items-center justify-center gap-2">
        {children}
      </span>
    </a>
  );
}
