import { ScanMode } from '../../types/simulator';

interface WelcomeStageProps {
  scanMode: ScanMode;
  onGetStarted: () => void;
}

export function WelcomeStage({ scanMode, onGetStarted }: WelcomeStageProps) {
  const isSimilar = scanMode === 'similar';

  return (
    <div className="flex-1 bg-white flex flex-col items-center justify-center px-8 py-10 text-center">
      {/* Vector duplicate & photo card illustration matching screenshot 1 */}
      <svg
        width="300"
        height="196"
        viewBox="0 0 300 196"
        fill="none"
        aria-hidden="true"
        className="mb-3"
      >
        <defs>
          <linearGradient id="cfAura" x1="40" y1="16" x2="255" y2="175" gradientUnits="userSpaceOnUse">
            <stop stopColor="#D9EAFF" />
            <stop offset="1" stopColor="#EEF6FF" />
          </linearGradient>
        </defs>
        <rect x="34" y="14" width="224" height="160" rx="44" fill="url(#cfAura)" />
        <rect
          x="68"
          y="36"
          width="152"
          height="108"
          rx="14"
          fill="#FFFFFF"
          stroke={isSimilar ? '#22C55E' : '#38BDF8'}
          strokeWidth="3"
        />

        {/* Top-right mint green duplicate pair */}
        <g filter="drop-shadow(0 4px 10px rgba(30,41,59,0.1))">
          <rect x="154" y="22" width="112" height="54" rx="10" fill="#ECFEF4" stroke="#BBF7D0" />
          <rect x="168" y="33" width="32" height="32" rx="6" fill="#22C55E" />
          <rect x="210" y="33" width="32" height="32" rx="6" fill="#4ADE80" />
          <circle cx="248" cy="24" r="9" fill="#22C55E" />
          <path d="M244 24l2.7 2.7 5-5.2" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* Left warm orange duplicate pair */}
        <g filter="drop-shadow(0 6px 12px rgba(30,41,59,0.1))">
          <rect x="24" y="60" width="126" height="62" rx="11" fill="#FFF9F0" stroke="#FED7AA" />
          <rect x="38" y="73" width="40" height="36" rx="7" fill="#FB923C" />
          <rect x="88" y="73" width="40" height="36" rx="7" fill="#FDBA74" />
          <circle cx="132" cy="62" r="10" fill="#22C55E" />
          <path d="M127.5 62l3 3 5.5-5.6" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* Bottom-right periwinkle blue pair */}
        <g filter="drop-shadow(0 4px 10px rgba(30,41,59,0.1))">
          <rect x="134" y="100" width="116" height="54" rx="10" fill="#F4F7FF" stroke="#C7D7FE" />
          <rect x="148" y="111" width="34" height="32" rx="7" fill="#6366F1" />
          <rect x="192" y="111" width="34" height="32" rx="7" fill="#818CF8" />
          <circle cx="234" cy="102" r="9" fill="#22C55E" />
          <path d="M230 102l2.7 2.7 5-5.2" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </svg>

      <h1 className="text-[22px] font-bold text-[#0F172A] tracking-tight">
        {isSimilar ? 'Similar Photos' : 'Duplicates'}
      </h1>
      <p className="mt-2 text-[13px] text-[#64748B] max-w-md">
        {isSimilar
          ? 'Find visually similar photos and keep the best shot automatically.'
          : 'Remove useless duplicates to free up valuable disk space.'}
      </p>

      <button
        type="button"
        onClick={onGetStarted}
        className="mt-6 w-[152px] h-10 rounded-[8px] bg-[#3B76F6] hover:bg-[#2563EB] active:bg-[#1D4ED8] text-white text-[14px] font-semibold shadow-[0_4px_14px_rgba(59,118,246,0.32)] cursor-pointer transition-colors"
      >
        Get Started
      </button>
    </div>
  );
}
