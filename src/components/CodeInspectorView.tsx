import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { SourceFileEntry } from '../data/sourceSnapshot';
import { SURFACE_CARD } from '../theme/tokens';

interface CodeInspectorViewProps {
  title: string;
  subtitle: string;
  files: SourceFileEntry[];
}

export function CodeInspectorView({
  title,
  subtitle,
  files,
}: CodeInspectorViewProps) {
  const [selectedPath, setSelectedPath] = useState(files[0]?.path ?? '');
  const [copied, setCopied] = useState(false);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const handleCopy = () => {
    if (!activeFile) return;
    navigator.clipboard?.writeText(activeFile.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <main className="flex-1 p-6 max-w-6xl w-full mx-auto flex flex-col gap-4 overflow-hidden">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-[#0B0F19]">{title}</h1>
          <p className="text-xs text-[#475467] mt-0.5">{subtitle}</p>
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4">
        <div className={`${SURFACE_CARD} p-3 flex flex-col gap-1 overflow-y-auto`}>
          {files.map((file) => {
            const active = file.path === activeFile?.path;
            return (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedPath(file.path)}
                className={`text-left p-2.5 rounded-[9px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#EFF6FF] text-[#0B0F19] ring-1 ring-[#2563EB]/30'
                    : 'bg-white hover:bg-[#F8F9FB] text-[#475467]'
                }`}
              >
                <div className="text-xs font-mono font-semibold text-[#0B0F19] truncate">
                  {file.path}
                </div>
                <div className="text-[11px] text-[#667085] mt-0.5 leading-snug">
                  {file.role}
                </div>
              </button>
            );
          })}
        </div>

        {activeFile && (
          <div className={`${SURFACE_CARD} flex flex-col overflow-hidden`}>
            <div className="px-4 py-3 border-b border-[#E6E8EE] bg-[#F8F9FB] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-xs font-mono font-semibold text-[#0B0F19] truncate">
                  {activeFile.path}
                </div>
                <div className="text-[11px] text-[#667085] truncate">
                  {activeFile.role}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#E6E8EE] rounded-[8px] text-[#0B0F19] hover:bg-[#F8F9FB] hover:border-[#D1D5DF] transition-colors shrink-0 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#475467]" aria-hidden="true" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <pre className="flex-1 p-4 overflow-auto text-xs font-mono leading-relaxed text-[#0B0F19] bg-white">
              <code>{activeFile.code}</code>
            </pre>
          </div>
        )}
      </div>
    </main>
  );
}
