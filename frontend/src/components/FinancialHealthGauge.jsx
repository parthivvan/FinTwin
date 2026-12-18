import useReducedMotion from '../lib/useReducedMotion';
import { useEffect, useRef, useState } from 'react';

export default function FinancialHealthGauge({
  score = 78,
  size = 200,
  strokeWidth = 14,
  label = 'Financial Vitality',
}) {
  const reduced = useReducedMotion();
  const arcRef = useRef(null);

  const normalizedScore = Math.max(0, Math.min(100, Math.round(score)));
  const [displayScore, setDisplayScore] = useState(0);

  // Smooth numeric counter animation
  useEffect(() => {
    if (reduced) return;
    const start = 0;
    const end = normalizedScore;
    const duration = 180;
    const startTime = performance.now();
    let animId;

    const frame = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      // Cubic ease-out
      const ease = 1 - Math.pow(1 - progress, 3);
      setDisplayScore(Math.round(start + (end - start) * ease));
      if (progress < 1) {
        animId = requestAnimationFrame(frame);
      }
    };

    animId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(animId);
  }, [normalizedScore, reduced]);

  // Geometry calculations for a clean 240-degree open gauge
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  // 240° arc (two thirds of a circle)
  const arcLength = circumference * (240 / 360);
  const strokeDashoffset = arcLength - (normalizedScore / 100) * arcLength;

  // Curated executive luminous tiers
  let scoreColor = 'var(--success)';
  let tier = 'Optimal Vitality';
  let tierSub = 'Strong compounding surplus buffer';

  if (normalizedScore < 50) {
    scoreColor = 'var(--danger)';
    tier = 'High Caution';
    tierSub = 'Elevated debt drag & low surplus';
  } else if (normalizedScore < 70) {
    scoreColor = 'var(--warn)';
    tier = 'Moderate';
    tierSub = 'Stable baseline; optimize discretionary leaks';
  } else if (normalizedScore < 85) {
    scoreColor = 'var(--success)';
    tier = 'Strong';
    tierSub = 'Healthy savings rate & prime credit';
  }

  useEffect(() => {
    const arc = arcRef.current;
    if (!arc) return;
    if (reduced) {
      arc.style.strokeDashoffset = String(strokeDashoffset);
      return;
    }
    arc.style.strokeDashoffset = String(arcLength);
    const timeout = setTimeout(() => {
      arc.style.strokeDashoffset = String(strokeDashoffset);
    }, 60);
    return () => clearTimeout(timeout);
  }, [arcLength, strokeDashoffset, reduced]);

  const scoreFontSize = Math.max(24, Math.round(size * 0.19));

  return (
    <div
      className="health-gauge-card"
      role="img"
      aria-label={`Financial health score ${normalizedScore} out of 100`}
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}
    >
      <div
        className="gauge-svg-container"
        style={{
          width: size,
          height: Math.round(size * 0.88),
          position: 'relative',
          overflow: 'visible',
        }}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="gauge-svg"
          style={{ overflow: 'visible' }}
        >
          

          {/* Background Track (Razor-sharp, non-blurry) */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeLinecap="round"
            transform={`rotate(150 ${size / 2} ${size / 2})`}
          />

          {/* Active Score Arc (Crisp gradient with subtle hardware-accelerated glow) */}
          <circle
            ref={arcRef}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={scoreColor}
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            transform={`rotate(150 ${size / 2} ${size / 2})`}
            className="gauge-meter-arc"
            style={{
              transition: 'stroke-dashoffset 1.1s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          />
        </svg>

        {/* Center Score & Tier Pill (Positioned perfectly inside arc center) */}
        <div
          className="gauge-center-content"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: Math.round(size * 0.12),
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <span
            className="gauge-number"
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: `${scoreFontSize}px`,
              fontWeight: 800,
              color: 'var(--text-primary)',
              lineHeight: 1,
              letterSpacing: '-0.03em',
            }}
          >
            {reduced ? normalizedScore : displayScore}
          </span>
          <span
            className="gauge-max"
            style={{
              fontSize: 'var(--microtype)',
              color: 'var(--text-muted)',
              fontWeight: 600,
              marginTop: 'var(--micro)',
              letterSpacing: '0.02em',
            }}
          >
            / 100
          </span>
          <span
            className="gauge-tier-pill"
            style={{
              fontSize: 'var(--microtype)',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              padding: 'var(--micro) var(--s)',
              borderRadius: 'var(--corner)',
              border: `1px solid color-mix(in srgb, ${scoreColor} 35%, transparent)`,
              color: scoreColor,
              background: `color-mix(in srgb, ${scoreColor} 10%, transparent)`,
              marginTop: 'var(--u)',
            }}
          >
            {tier}
          </span>
        </div>
      </div>

      {/* Label and Subtitle below gauge */}
      <div className="gauge-info-col" style={{ textAlign: 'center', marginTop: 'var(--control-gap)' }}>
        <h4
          className="gauge-label"
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'var(--body)',
            fontWeight: 700,
            color: 'var(--text-primary)',
            letterSpacing: '-0.01em',
          }}
        >
          {label}
        </h4>
        <p
          className="gauge-sub"
          style={{
            fontSize: 'var(--tiny)',
            color: 'var(--text-secondary)',
            marginTop: 'var(--micro)',
            lineHeight: 1.4,
            maxWidth: `${size + 30}px`,
          }}
        >
          {tierSub}
        </p>
      </div>
    </div>
  );
}
