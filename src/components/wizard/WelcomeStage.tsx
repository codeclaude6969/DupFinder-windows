import { ScanMode } from '../../types/simulator';
import { Button } from '../common';

interface WelcomeStageProps {
  scanMode: ScanMode;
  onGetStarted: () => void;
}

export function WelcomeStage({ scanMode, onGetStarted }: WelcomeStageProps) {
  const isSimilar = scanMode === 'similar';
  const accentColor = isSimilar ? '#10B981' : '#2563EB';
  const accentTint = isSimilar ? '#ECFDF5' : '#EFF4FF';

  return (
    <div className="flex-1 bg-[var(--cf-surface)] flex flex-col items-center justify-center px-8 py-10 text-center">
      {/* Minimal architectural dual-photo-frame graphic */}
      <svg
        width="248"
        height="164"
        viewBox="0 0 248 164"
        fill="none"
        aria-hidden="true"
        className="mb-4"
      >
        <rect
          x="24"
          y="12"
          width="200"
          height="136"
          rx="18"
          fill="#FAFAFB"
          stroke="#E8EAEF"
        />
        <rect
          x="44"
          y="34"
          width="108"
          height="88"
          rx="10"
          fill="#F3F4F6"
          stroke="#D8DCE3"
        />
        <path
          d="M66 98 L86 78 L104 92 L116 82 L130 98"
          stroke="#9CA3AF"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <g filter="drop-shadow(0 6px 14px rgba(15,23,42,0.08))">
          <rect
            x="92"
            y="24"
            width="112"
            height="92"
            rx="10"
            fill="#FFFFFF"
            stroke={accentColor}
          />
          <rect x="102" y="34" width="92" height="56" rx="6" fill={accentTint} />
          <circle cx="121" cy="49" r="5" fill={accentColor} />
          <path
            d="M118 78 L136 60 L152 72 L164 62 L178 78"
            stroke={accentColor}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="102" y="98" width="52" height="5" rx="2.5" fill="#E8EAEF" />
          <rect x="164" y="98" width="30" height="5" rx="2.5" fill="#F3F4F6" />
          <circle cx="201" cy="27" r="11" fill={accentColor} stroke="#FFFFFF" strokeWidth="2" />
          <path
            d="M196.5 27l3 3 5.5-5.5"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>

      <h1 className="text-[21px] font-bold text-[var(--cf-text-strong)] tracking-tight">
        {isSimilar ? 'Find Similar Photos' : 'Find Duplicate Photos'}
      </h1>
      <p className="mt-2 text-[12.5px] text-[var(--cf-text-muted)] max-w-md leading-relaxed">
        {isSimilar
          ? 'Group visually similar shots and keep your sharpest photo automatically.'
          : 'Detect byte-identical photos locally and reclaim disk space safely.'}
      </p>

      <div className="mt-5">
        <Button variant="primary" size="md" onClick={onGetStarted}>
          Get Started
        </Button>
      </div>
    </div>
  );
}
