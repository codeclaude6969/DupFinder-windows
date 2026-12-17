import { Check, FolderOpen, Maximize2 } from 'lucide-react';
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
            className={`group relative h-[156px] rounded-[10px] bg-[#F3F4F6] border overflow-hidden p-2 flex items-center justify-center cursor-pointer transition-colors ${
              member.selectedForRemoval
                ? 'border-[#FECACA]'
                : 'border-[#E8EAEF] hover:border-[#D8DCE3]'
            }`}
          >
            <SafeImage
              src={member.imageUrl}
              alt={member.fileName}
              className={`w-full h-full object-contain rounded-[4px] transition-opacity ${
                member.selectedForRemoval ? 'opacity-70' : 'opacity-100'
              }`}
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
              className={`absolute bottom-2.5 left-2.5 w-5 h-5 rounded-full flex items-center justify-center border shadow-xs cursor-pointer transition-colors ${
                member.selectedForRemoval
                  ? 'bg-[#DC2626] border-[#DC2626] text-white'
                  : 'bg-white/95 border-[#D8DCE3] text-transparent hover:border-[#2563EB]'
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
                title="Compare in fullscreen"
                aria-label={`Inspect ${member.fileName}`}
                className="w-7 h-7 rounded-[7px] bg-[#111317]/80 hover:bg-[#2563EB] text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded-[5px] bg-[#111317]/75 text-white text-[10px] font-medium tabular-nums">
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
    <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#E8EAEF]">
      {group.members.map((member) => {
        const isBestRes = member.width * member.height === maxPixels;
        const isLargestSize = member.sizeBytes === maxSize;
        return (
          <div
            key={member.id}
            onClick={() => onSelectCandidate(member.id)}
            className="px-4 py-3.5 flex items-start gap-4 bg-white hover:bg-[#FAFAFB] transition-colors"
          >
            <div
              onDoubleClick={() => onInspectLightbox(member)}
              className={`relative w-[138px] h-[88px] rounded-[8px] bg-[#F3F4F6] border overflow-hidden p-1.5 shrink-0 flex items-center justify-center cursor-pointer ${
                member.selectedForRemoval ? 'border-[#FECACA]' : 'border-[#E8EAEF]'
              }`}
            >
              <SafeImage
                src={member.imageUrl}
                alt={member.fileName}
                className={`w-full h-full object-contain ${
                  member.selectedForRemoval ? 'opacity-70' : 'opacity-100'
                }`}
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleMemberSelection(group.id, member.id);
                }}
                aria-label={`Toggle ${member.fileName} removal`}
                className={`absolute bottom-1.5 left-1.5 w-4 h-4 rounded-full flex items-center justify-center border shadow-xs cursor-pointer ${
                  member.selectedForRemoval
                    ? 'bg-[#DC2626] border-[#DC2626] text-white'
                    : 'bg-white/95 border-[#D8DCE3] text-transparent'
                }`}
              >
                <Check className="w-2.5 h-2.5" strokeWidth={3} aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[#0B0F19] truncate">
                  {member.fileName}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onKeepOnlyMember(group.id, member.id);
                    }}
                    className="h-6 px-2 rounded-[6px] border border-[#E8EAEF] bg-white hover:bg-[#F0F5FF] hover:text-[#2563EB] text-[11px] font-medium text-[#1F2937] cursor-pointer transition-colors"
                  >
                    Keep only
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onInspectLightbox(member);
                    }}
                    title="Open compare viewer"
                    className="h-6 px-2 rounded-[6px] border border-[#E8EAEF] bg-white hover:bg-[#F7F8FA] text-[11px] font-medium text-[#1F2937] inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <FolderOpen className="w-3 h-3 text-[#6B7280]" aria-hidden="true" />
                    <span>Compare</span>
                  </button>
                </div>
              </div>

              <div className="mt-1.5 grid grid-cols-[112px_1fr] gap-y-1 text-[12px]">
                <span className="text-[#6B7280]">File size</span>
                <span
                  className={`tabular-nums font-medium ${
                    isLargestSize ? 'text-[#2563EB]' : 'text-[#1F2937]'
                  }`}
                >
                  {formatBytes(member.sizeBytes)}
                </span>

                <span className="text-[#6B7280]">Modified</span>
                <span className="text-[#1F2937] tabular-nums">{member.modifiedIso}</span>

                <span className="text-[#6B7280]">Location</span>
                <span className="text-[#1F2937] truncate">{member.fullPath}</span>

                <span className="text-[#6B7280]">Dimensions</span>
                <span
                  className={`tabular-nums font-medium ${
                    isBestRes ? 'text-[#10B981]' : 'text-[#1F2937]'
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
