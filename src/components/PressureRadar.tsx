import { useEffect, useState } from 'react';
import type { PressureScores, Verdict } from '../../shared/types.ts';
import { TiltCard } from './TiltCard.tsx';
import { useMotionConfig } from '../hooks/useMotionConfig.ts';

interface PressureRadarProps {
  pressure: PressureScores;
  verdict: Verdict;
}

const AXES: Array<{
  key: keyof PressureScores;
  label: string;
  angleDeg: number;
  anchor: 'middle' | 'start' | 'end';
  dx: number;
  dy: number;
}> = [
  { key: 'urgency', label: 'Urgency', angleDeg: -90, anchor: 'middle', dx: 0, dy: -16 },
  { key: 'fear', label: 'Fear', angleDeg: -18, anchor: 'start', dx: 12, dy: -2 },
  { key: 'authority', label: 'Authority', angleDeg: 54, anchor: 'start', dx: 10, dy: 16 },
  { key: 'secrecy', label: 'Secrecy', angleDeg: 126, anchor: 'end', dx: -10, dy: 16 },
  { key: 'greed', label: 'Greed', angleDeg: 198, anchor: 'end', dx: -12, dy: -2 },
];

const RINGS = [25, 50, 75, 100];
const CX = 190;
const CY = 152;
const MAX_R = 96;

function polarToXY(angleDeg: number, radius: number): [number, number] {
  const rad = (angleDeg * Math.PI) / 180;
  return [CX + radius * Math.cos(rad), CY + radius * Math.sin(rad)];
}

function getPolygonPoints(radiusValues: number[]): string {
  return AXES.map((axis, idx) => {
    const r = (Math.max(0, Math.min(100, radiusValues[idx])) / 100) * MAX_R;
    const [x, y] = polarToXY(axis.angleDeg, r);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
}

export function PressureRadar({ pressure, verdict }: PressureRadarProps) {
  const { allowRichMotion } = useMotionConfig();
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!allowRichMotion) {
      setProgress(1);
      return;
    }

    setProgress(0);
    let rafId = 0;
    const duration = 760;
    const start = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setProgress(eased);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [pressure, verdict, allowRichMotion]);

  const rawValues = AXES.map((a) => pressure[a.key]);
  const maxVal = Math.max(...rawValues);
  const animatedValues = rawValues.map((v) => v * progress);

  const strokeColor =
    verdict === 'likely_scam'
      ? '#FB7185'
      : verdict === 'be_careful'
        ? '#FBBF24'
        : '#38BDF8';
  const fillColor =
    verdict === 'likely_scam'
      ? 'rgba(251, 113, 133, 0.28)'
      : verdict === 'be_careful'
        ? 'rgba(251, 191, 36, 0.24)'
        : 'rgba(56, 189, 248, 0.22)';

  const sortedTop = [...AXES]
    .map((a) => ({ label: a.label, value: pressure[a.key] }))
    .sort((a, b) => b.value - a.value);

  const explanation =
    maxVal <= 15
      ? 'Little to no manipulation pressure was spotted across urgency, fear, authority, secrecy, or greed.'
      : `Strongest pressure here: ${sortedTop[0].label.toLowerCase()}${
          sortedTop[1].value >= 30
            ? ` and ${sortedTop[1].label.toLowerCase()}`
            : ''
        }, used to make you act before checking.`;

  const ariaSummary = AXES.map(
    (a) => `${a.label} ${pressure[a.key]} out of 100`,
  ).join(', ');

  return (
    <TiltCard className="glass-panel rounded-[28px] p-6 sm:p-8">
      <h4 className="text-2xl font-bold text-white">How they pressure you</h4>

      <div className="mt-4 flex flex-col items-center">
        <svg
          viewBox="0 0 380 304"
          className="h-auto w-full max-w-[360px]"
          role="img"
          aria-label={`Pressure radar chart: ${ariaSummary}`}
        >
          <desc>{ariaSummary}</desc>

          {/* Concentric pentagon grid rings */}
          {RINGS.map((ring) => (
            <polygon
              key={ring}
              points={getPolygonPoints([ring, ring, ring, ring, ring])}
              fill="none"
              stroke="rgba(255, 255, 255, 0.14)"
              strokeWidth={ring === 100 ? '1.4' : '1'}
            />
          ))}

          {/* Axis spokes */}
          {AXES.map((axis) => {
            const [x, y] = polarToXY(axis.angleDeg, MAX_R);
            return (
              <line
                key={axis.key}
                x1={CX}
                y1={CY}
                x2={x}
                y2={y}
                stroke="rgba(255, 255, 255, 0.16)"
                strokeWidth="1"
              />
            );
          })}

          {/* Animated pressure polygon */}
          <polygon
            points={getPolygonPoints(animatedValues)}
            fill={fillColor}
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />

          {/* Vertex dots */}
          {AXES.map((axis, idx) => {
            const r = (Math.max(0, Math.min(100, animatedValues[idx])) / 100) * MAX_R;
            const [x, y] = polarToXY(axis.angleDeg, r);
            return (
              <circle
                key={`dot-${axis.key}`}
                cx={x}
                cy={y}
                r="4"
                fill={strokeColor}
                stroke="#040B24"
                strokeWidth="1.5"
              />
            );
          })}

          {/* Accessible axis text labels */}
          {AXES.map((axis) => {
            const [lx, ly] = polarToXY(axis.angleDeg, MAX_R);
            const value = pressure[axis.key];
            return (
              <text
                key={`label-${axis.key}`}
                x={lx + axis.dx}
                y={ly + axis.dy}
                textAnchor={axis.anchor}
                className="fill-zinc-100 text-[13px] font-semibold"
              >
                {axis.label} ({value})
              </text>
            );
          })}
        </svg>

        {/* Screen-reader & quick-scan accessible text summary */}
        <ul className="sr-only">
          {AXES.map((axis) => (
            <li key={`sr-${axis.key}`}>
              {axis.label}: {pressure[axis.key]} out of 100
            </li>
          ))}
        </ul>
      </div>

      <p className="mt-3 text-[17px] leading-relaxed text-zinc-300">
        {explanation}
      </p>
    </TiltCard>
  );
}
