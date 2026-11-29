import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { SourceFileEntry } from '../data/sourceSnapshot';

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
          <h1 className="text-lg font-bold text-[#111827]">{title}</h1>
          <p className="text-xs text-[#4B5563] mt-0.5">{subtitle}</p>
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4">
        {/* File Tree List */}
        <div className="bg-white border border-[#E2E6EC] rounded-xl p-3 flex flex-col gap-1.5 overflow-y-auto">
          {files.map((file) => {
            const active = file.path === activeFile?.path;
            return (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedPath(file.path)}
                className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#EAF3FC] border-[#0F6CBD]/40 text-[#111827]'
                    : 'bg-white border-transparent hover:bg-[#F6F7F9] text-[#4B5563]'
                }`}
              >
                <div className="text-xs font-mono font-semibold text-[#111827] truncate">
                  {file.path}
                </div>
                <div className="text-[11px] text-[#6B7280] mt-0.5 leading-snug">
                  {file.role}
                </div>
              </button>
            );
          })}
        </div>

        {/* Code Viewer */}
        {activeFile && (
          <div className="bg-white border border-[#E2E6EC] rounded-xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E6EC] bg-[#F6F7F9] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-xs font-mono font-semibold text-[#111827] truncate">
                  {activeFile.path}
                </div>
                <div className="text-[11px] text-[#6B7280] truncate">
                  {activeFile.role}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] rounded-md text-[#111827] hover:bg-[#F0F2F5] transition-colors shrink-0 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#16A34A]" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#4B5563]" aria-hidden="true" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <pre className="flex-1 p-4 overflow-auto text-xs font-mono leading-relaxed text-[#111827] bg-white">
              <code>{activeFile.code}</code>
            </pre>
          </div>
        )}
      </div>
    </main>
  );
}
