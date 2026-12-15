import { Check, FolderOpen, Maximize2, X } from 'lucide-react';
import { DuplicateGroup, ImageMember } from '../../types/simulator';
import { formatBytes } from '../../utils/format';
import { SafeImage } from '../common';

interface MemberViewsProps {
  group: DuplicateGroup;
  onSelectCandidate: (memberId: string) => void;
  onToggleMemberSelection: (groupId: string, memberId: string) => void;
  onInspectLightbox: (member: ImageMember) => void;
}

export function ResultsGridView({
  group,
  onSelectCandidate,
  onToggleMemberSelection,
  onInspectLightbox,
}: MemberViewsProps) {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5">
        {group.members.map((member) => (
          <div
            key={member.id}
            onClick={() => onSelectCandidate(member.id)}
            onDoubleClick={() => onInspectLightbox(member)}
            className={`group relative h-[152px] rounded-[9px] bg-[#EEF2F7] border overflow-hidden p-2 flex items-center justify-center cursor-pointer transition-colors ${
              member.selectedForRemoval
                ? 'border-[#3B76F6] ring-2 ring-[#3B76F6]/20'
                : 'border-[#E2E8F0] hover:border-[#CBD5E1]'
            }`}
          >
            <SafeImage
              src={member.imageUrl}
              alt={member.fileName}
              className="w-full h-full object-contain rounded-[4px]"
            />

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMemberSelection(group.id, member.id);
              }}
              aria-label={
                member.selectedForRemoval
                  ? `Keep ${member.fileName}`
                  : `Select ${member.fileName} for removal`
              }
              className={`absolute bottom-2.5 left-2.5 w-5 h-5 rounded-full flex items-center justify-center border shadow-sm cursor-pointer transition-colors ${
                member.selectedForRemoval
                  ? 'bg-[#3B76F6] border-[#3B76F6] text-white'
                  : 'bg-white/95 border-[#CBD5E1] text-transparent hover:border-[#3B76F6]'
              }`}
            >
              <Check className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
            </button>

            <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onInspectLightbox(member);
                }}
                title="Inspect large preview"
                aria-label={`Inspect ${member.fileName}`}
                className="w-7 h-7 rounded-[6px] bg-white/95 border border-[#E2E8F0] text-[#334155] hover:text-[#3B76F6] flex items-center justify-center shadow-sm cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="absolute bottom-2 right-2.5 px-1.5 py-0.5 rounded bg-black/55 text-white text-[10px] font-medium tabular-nums">
              {formatBytes(member.sizeBytes)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ResultsDetailsView({
  group,
  onSelectCandidate,
  onToggleMemberSelection,
  onKeepOnlyMember,
  onInspectLightbox,
}: MemberViewsProps & {
  onKeepOnlyMember: (groupId: string, memberId: string) => void;
}) {
  const maxPixels = Math.max(...group.members.map((m) => m.width * m.height));
  const maxSize = Math.max(...group.members.map((m) => m.sizeBytes));

  return (
    <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#F1F5F9]">
      {group.members.map((member) => {
        const isBestRes = member.width * member.height === maxPixels;
        const isLargestSize = member.sizeBytes === maxSize;
        return (
          <div
            key={member.id}
            onClick={() => onSelectCandidate(member.id)}
            className={`p-3.5 flex items-start gap-4 transition-colors ${
              member.selectedForRemoval ? 'bg-[#F8FAFC]' : 'bg-white hover:bg-[#F8FAFC]/60'
            }`}
          >
            <div
              onDoubleClick={() => onInspectLightbox(member)}
              className="relative w-[138px] h-[88px] rounded-[8px] bg-[#EEF2F7] border border-[#E2E8F0] overflow-hidden p-1.5 shrink-0 flex items-center justify-center cursor-pointer"
            >
              <SafeImage
                src={member.imageUrl}
                alt={member.fileName}
                className="w-full h-full object-contain"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleMemberSelection(group.id, member.id);
                }}
                aria-label={`Toggle ${member.fileName} removal`}
                className={`absolute bottom-1.5 left-1.5 w-4 h-4 rounded-full flex items-center justify-center border shadow-sm cursor-pointer ${
                  member.selectedForRemoval
                    ? 'bg-[#3B76F6] border-[#3B76F6] text-white'
                    : 'bg-white/95 border-[#CBD5E1] text-transparent'
                }`}
              >
                <Check className="w-2.5 h-2.5" strokeWidth={3} aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-bold text-[#0F172A] truncate">
                  {member.fileName}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onKeepOnlyMember(group.id, member.id);
                    }}
                    className="h-6 px-2 rounded-[5px] border border-[#E2E8F0] bg-white hover:bg-[#EFF6FF] hover:text-[#3B76F6] text-[11px] font-medium text-[#334155] cursor-pointer"
                  >
                    Keep only
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onInspectLightbox(member);
                    }}
                    title="Inspect large view"
                    className="h-6 px-2 rounded-[5px] border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[11px] font-medium text-[#334155] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FolderOpen className="w-3 h-3" aria-hidden="true" />
                    <span>Inspect</span>
                  </button>
                </div>
              </div>

              <div className="mt-1.5 grid grid-cols-[128px_1fr] gap-y-1 text-[12px]">
                <span className="text-[#94A3B8]">Document size</span>
                <span
                  className={`tabular-nums font-medium ${
                    isLargestSize ? 'text-[#2563EB]' : 'text-[#334155]'
                  }`}
                >
                  {formatBytes(member.sizeBytes)}
                </span>

                <span className="text-[#94A3B8]">Last modified time</span>
                <span className="text-[#334155] tabular-nums">{member.modifiedIso}</span>

                <span className="text-[#94A3B8]">File path</span>
                <span className="text-[#334155] truncate">{member.fullPath}</span>

                <span className="text-[#94A3B8]">Pixel dimensions</span>
                <span
                  className={`tabular-nums font-medium ${
                    isBestRes ? 'text-[#15803D]' : 'text-[#334155]'
                  }`}
                >
                  {member.width}×{member.height}
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ResultsLightbox({
  member,
  onClose,
}: {
  member: ImageMember | null;
  onClose: () => void;
}) {
  if (!member) return null;
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl h-[80vh] rounded-[12px] bg-white border border-[#E2E8F0] shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="h-12 px-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[13px] font-bold text-[#0F172A] truncate">{member.fileName}</div>
            <div className="text-[11px] text-[#64748B] truncate">
              {member.width}×{member.height} · {formatBytes(member.sizeBytes)} · {member.fullPath}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close large view"
            className="w-8 h-8 rounded-[7px] hover:bg-[#F1F5F9] flex items-center justify-center text-[#475467] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 min-h-0 bg-[#F8FAFC] p-4 flex items-center justify-center">
          <SafeImage
            src={member.imageUrl}
            alt={member.fileName}
            className="max-w-full max-h-full object-contain rounded-[6px]"
          />
        </div>
      </div>
    </div>
  );
}
