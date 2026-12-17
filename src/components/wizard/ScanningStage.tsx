import { SURFACE_CARD } from '../../theme/tokens';
import { ImageMember, ScanProgressState } from '../../types/simulator';
import { Button, SafeImage } from '../common';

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
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct / 100);

  return (
    <div className="flex-1 min-h-0 bg-[var(--cf-canvas)] p-4 flex flex-col gap-3">
      <div className="flex-1 min-h-0 flex gap-3">
        {/* Left Progress Card */}
        <div className={`w-[212px] shrink-0 ${SURFACE_CARD} p-4 flex flex-col items-center`}>
          <h2 className="text-[13.5px] font-semibold text-[var(--cf-text-strong)]">
            {isScanning ? 'Scanning' : 'Scan Stopped'}
          </h2>

          <div className="relative w-[112px] h-[112px] my-4 flex items-center justify-center">
            <svg width="112" height="112" viewBox="0 0 112 112" className="-rotate-90">
              <circle
                cx="56"
                cy="56"
                r={radius}
                fill="#FAFAFB"
                stroke="#E8EAEF"
                strokeWidth="3.5"
              />
              <circle
                cx="56"
                cy="56"
                r={radius}
                fill="transparent"
                stroke="#10B981"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-200"
              />
            </svg>
            <span className="absolute text-[17px] font-bold text-[var(--cf-text-strong)] tabular-nums">
              {pct.toFixed(2)}%
            </span>
          </div>

          <div className="w-full text-center space-y-1">
            <div className="text-[12px] text-[var(--cf-text-muted)] tabular-nums">
              Elapsed {formatElapsed(scanState.elapsedSecs)}
            </div>
            <div className="text-[11px] text-[var(--cf-text)] truncate px-1">
              {scanState.currentFolder || 'Preparing folders...'}
            </div>
          </div>

          <div className="mt-4 pt-3.5 border-t border-[var(--cf-hairline)] w-full">
            <div className="text-[11px] font-medium text-[var(--cf-text-muted)]">Analyzed</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-[14px] font-bold text-[var(--cf-text-strong)] tabular-nums">
                {scanState.scannedCount}
              </span>
              <span className="text-[12px] text-[var(--cf-text-muted)]">images</span>
            </div>
            <div className="mt-0.5 text-[12.5px] font-semibold text-[var(--cf-text)] tabular-nums">
              {formatDetailedBytes(scanState.foundBytes)}
            </div>
          </div>
        </div>

        {/* Right Live Preview Card */}
        <div className={`flex-1 min-w-0 ${SURFACE_CARD} p-4 overflow-y-auto flex flex-col`}>
          {previewItems.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-2">
              <svg width="164" height="120" viewBox="0 0 164 120" fill="none" aria-hidden="true">
                <line x1="22" y1="104" x2="142" y2="104" stroke="#E8EAEF" strokeWidth="1.4" />
                <path
                  d="M42 34l20-7 9 23-20 7z M74 18l16 5-5 16-16-5z M96 30l22 7-7 22-22-7z"
                  stroke="#6B7280"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
                <rect
                  x="42"
                  y="74"
                  width="80"
                  height="30"
                  rx="4"
                  fill="#FFFFFF"
                  stroke="#6B7280"
                  strokeWidth="1.4"
                />
              </svg>
              <span className="text-[12px] text-[var(--cf-text-muted)]">
                Indexing image headers...
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {previewItems.map((item) => (
                <div
                  key={item.id}
                  className="h-[136px] rounded-[8px] bg-[var(--cf-tile)] border border-[var(--cf-hairline)] overflow-hidden p-2 flex items-center justify-center"
                >
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.fileName}
                    className="w-full h-full object-contain"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Compact Bottom Bar */}
      <div className="h-[var(--cf-btn-h-sm)] flex items-center justify-between shrink-0">
        <Button variant="secondary" size="sm" disabled={isScanning} onClick={onBack}>
          Back
        </Button>

        <Button variant="secondary" size="sm" onClick={isScanning ? onCancelScan : onBack}>
          {isScanning ? 'Stop Scanning' : 'Scan Again'}
        </Button>
      </div>
    </div>
  );
}
