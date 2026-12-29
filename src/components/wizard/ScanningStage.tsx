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

  return (
    <div className="flex-1 min-h-0 bg-[var(--cf-surface)] flex flex-col items-center justify-center px-8 py-8 gap-6">
      {/* Centered minimal progress block */}
      <div className="w-full max-w-[460px] flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-[21px] font-bold tracking-tight text-[var(--cf-text-strong)] font-[var(--font-display)]">
            {isScanning ? 'Scanning photos...' : 'Scan stopped'}
          </h2>
          <span
            className={`text-[16px] font-semibold tabular-nums shrink-0 ${
              isScanning ? 'text-[var(--cf-accent)]' : 'text-[var(--cf-text-muted)]'
            }`}
          >
            {pct.toFixed(1)}%
          </span>
        </div>

        {/* Thin flat macOS progress bar */}
        <div className="h-[6px] w-full rounded-full bg-[var(--cf-ctrl-fill)] overflow-hidden">
          <div
            className={`relative h-full rounded-full overflow-hidden transition-all duration-[var(--cf-dur-modal)] ease-[var(--cf-ease-out)] ${
              isScanning ? 'bg-[var(--cf-accent)]' : 'bg-[var(--cf-modal-switch-off)]'
            }`}
            style={{ width: `${pct}%` }}
          >
            {isScanning && (
              <div
                aria-hidden="true"
                className="cf-progress-sheen absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/40 to-transparent"
              />
            )}
          </div>
        </div>

        {/* Quiet single-line path + stats */}
        <div className="flex items-center justify-between gap-4 text-[12px]">
          <span className="text-[var(--cf-text-muted)] truncate min-w-0">
            {scanState.currentFolder || 'Preparing folders...'}
          </span>
          <span className="font-medium text-[var(--cf-text)] tabular-nums whitespace-nowrap shrink-0">
            {scanState.scannedCount} photos · {formatDetailedBytes(scanState.foundBytes)} ·{' '}
            {formatElapsed(scanState.elapsedSecs)}
          </span>
        </div>
      </div>

      {/* Subtle borderless live thumbnail strip */}
      {previewItems.length > 0 && (
        <div className="w-full max-w-[640px] rounded-[var(--cf-radius-modal-ctrl)] bg-[var(--cf-rail)] p-2 flex items-center justify-center gap-2 overflow-hidden">
          {previewItems.slice(0, 8).map((item) => (
            <div
              key={item.id}
              className="w-[60px] h-[60px] rounded-[8px] bg-[var(--cf-tile)] overflow-hidden shrink-0"
            >
              <SafeImage
                src={item.imageUrl}
                alt={item.fileName}
                className="w-full h-full object-cover"
              />
            </div>
          ))}
        </div>
      )}

      {/* Minimal centered actions */}
      <div className="flex items-center justify-center gap-2.5">
        {!isScanning && (
          <Button variant="secondary" size="md" onClick={onBack}>
            Back
          </Button>
        )}
        <Button
          variant={isScanning ? 'secondary' : 'primary'}
          size="md"
          onClick={isScanning ? onCancelScan : onBack}
        >
          {isScanning ? 'Stop Scan' : 'Scan Again'}
        </Button>
      </div>
    </div>
  );
}
