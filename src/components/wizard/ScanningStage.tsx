import { ImageMember, ScanProgressState } from '../../types/simulator';
import { SafeImage } from '../common';

interface ScanningStageProps {
  scanState: ScanProgressState;
  previewItems: ImageMember[];
  onCancelScan: () => void;
  onBack: () => void;
}

function formatElapsed(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatDetailedBytes(bytes: number): string {
  if (bytes <= 0) return '0 Byte';
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function ScanningStage({
  scanState,
  previewItems,
  onCancelScan,
  onBack,
}: ScanningStageProps) {
  const isScanning =
    scanState.phase === 'walking' ||
    scanState.phase === 'hashing' ||
    scanState.phase === 'grouping';

  const pct = Math.max(0, Math.min(100, scanState.percent));
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct / 100);

  return (
    <div className="flex-1 min-h-0 bg-gradient-to-br from-[#DCE7FC] via-[#EFF4FF] to-[#F6F9FF] p-4 flex flex-col gap-3">
      <div className="flex-1 min-h-0 flex gap-3">
        {/* Left Progress Card */}
        <div className="w-[204px] shrink-0 rounded-[12px] border border-[#E2E8F0] bg-white p-4 flex flex-col items-center">
          <h2 className="text-[14px] font-semibold text-[#1E293B]">
            {isScanning ? 'Scanning' : 'Scan Stopped'}
          </h2>

          <div className="relative w-[116px] h-[116px] my-3.5 flex items-center justify-center">
            <svg width="116" height="116" viewBox="0 0 116 116" className="-rotate-90">
              <circle
                cx="58"
                cy="58"
                r={radius}
                fill="#E6F9EE"
                stroke="#E2E8F0"
                strokeWidth="4.5"
              />
              <circle
                cx="58"
                cy="58"
                r={radius}
                fill="transparent"
                stroke="#22C55E"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-200"
              />
            </svg>
            <span className="absolute text-[20px] font-bold text-[#22C55E] tabular-nums">
              {pct.toFixed(2)}%
            </span>
          </div>

          <div className="w-full text-center space-y-1">
            <div className="text-[12px] text-[#64748B] tabular-nums">
              Elapsed time {formatElapsed(scanState.elapsedSecs)}
            </div>
            <div className="text-[11px] text-[#1E293B] truncate px-1">
              {scanState.currentFolder || 'Preparing folders...'}
            </div>
          </div>

          <div className="mt-4 w-full rounded-[10px] border border-[#E2E8F0] p-3">
            <div className="text-[12px] text-[#64748B]">Found</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-[14px] font-bold text-[#0F172A] tabular-nums">
                {scanState.scannedCount}
              </span>
              <span className="text-[12px] text-[#64748B]">images</span>
            </div>
            <div className="mt-1 text-[13px] font-bold text-[#0F172A] tabular-nums">
              {formatDetailedBytes(scanState.foundBytes)}
            </div>
          </div>
        </div>

        {/* Right Live Preview Card (Empty Box -> Populated Photo Cards) */}
        <div className="flex-1 min-w-0 rounded-[12px] border border-[#E2E8F0] bg-white p-4 overflow-y-auto flex flex-col">
          {previewItems.length === 0 ? (
            <div className="flex-1 flex items-center justify-center">
              <svg width="180" height="140" viewBox="0 0 180 140" fill="none" aria-hidden="true">
                <line x1="14" y1="122" x2="166" y2="122" stroke="#E2E8F0" strokeWidth="1.5" />
                <path
                  d="M44 36l22-8 10 26-22 8z M80 18l18 6-6 18-18-6z M104 32l24 8-8 24-24-8z"
                  stroke="#475569"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <rect x="46" y="88" width="88" height="34" fill="#FFFFFF" stroke="#475569" strokeWidth="1.5" />
                <path
                  d="M46 88l-10 14h34l10-14z M102 88h34l10 14h-34z"
                  fill="#DCE6F7"
                  stroke="#475569"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {previewItems.map((item) => (
                <div
                  key={item.id}
                  className="relative h-[138px] rounded-[8px] bg-[#EEF2F7] border border-[#E2E8F0] overflow-hidden p-2 flex items-center justify-center"
                >
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.fileName}
                    className="w-full h-full object-contain"
                  />
                  <span className="absolute bottom-2.5 left-2.5 w-3.5 h-3.5 rounded-full bg-white flex items-center justify-center shadow-sm">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#94A3B8]" />
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="h-[38px] flex items-center justify-between shrink-0">
        <button
          type="button"
          disabled={isScanning}
          onClick={onBack}
          className={`w-[96px] h-[38px] rounded-[8px] border text-[13px] font-medium transition-colors ${
            isScanning
              ? 'border-[#E2E8F0] bg-white/60 text-[#94A3B8] cursor-not-allowed'
              : 'border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#1E293B] cursor-pointer'
          }`}
        >
          Back
        </button>

        <button
          type="button"
          onClick={isScanning ? onCancelScan : onBack}
          className="w-[128px] h-[38px] rounded-[8px] border border-[#3B76F6] bg-white hover:bg-[#EBF2FF] text-[13px] font-medium text-[#3B76F6] cursor-pointer transition-colors"
        >
          {isScanning ? 'Stop scanning' : 'Scan Again'}
        </button>
      </div>
    </div>
  );
}
