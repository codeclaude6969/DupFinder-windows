import { RiCheckLine as Check, RiFullscreenLine as Maximize2, RiMoreFill as MoreHorizontal, RiDeleteBinLine as Trash2 } from '@remixicon/react';
import { useEffect, useRef, useState } from 'react';
import { POPOVER_SURFACE } from '../../theme/tokens';
import { DuplicateGroup, ImageMember } from '../../types/simulator';
import { formatBytes } from '../../utils/format';
import { Checkbox, IconButton, SafeImage } from '../common';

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
            onClick={() => onToggleMemberSelection(group.id, member.id)}
            onDoubleClick={() => {
              onSelectCandidate(member.id);
              onInspectLightbox(member);
            }}
            className="group relative h-[154px] rounded-[var(--cf-radius-card)] bg-[var(--cf-tile)] border-0 shadow-none overflow-hidden p-2 flex items-center justify-center cursor-pointer"
          >
            <SafeImage
              src={member.imageUrl}
              alt={member.fileName}
              className={`w-full h-full object-contain rounded-[4px] transition-opacity ${
                member.selectedForRemoval ? 'opacity-65' : 'opacity-100'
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
              className={`absolute bottom-2 left-2 w-[var(--cf-checkbox-size)] h-[var(--cf-checkbox-size)] rounded-[var(--cf-checkbox-radius)] border-0 shadow-none flex items-center justify-center cursor-pointer transition-colors ${
                member.selectedForRemoval
                  ? 'bg-[var(--cf-danger)] text-white'
                  : 'bg-white/85 text-transparent group-hover:bg-white'
              }`}
            >
              <Check className="w-2.5 h-2.5" aria-hidden="true" />
            </button>

            <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectCandidate(member.id);
                  onInspectLightbox(member);
                }}
                title="Compare in fullscreen"
                aria-label={`Inspect ${member.fileName}`}
                className="w-6 h-6 rounded-[var(--cf-radius-xs)] border-0 bg-[var(--cf-toast-bg)] hover:bg-[var(--cf-accent)] text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <Maximize2 className="w-3 h-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!member.selectedForRemoval) {
                    onToggleMemberSelection(group.id, member.id);
                  }
                }}
                title="Mark for removal"
                aria-label={`Delete ${member.fileName}`}
                className="w-6 h-6 rounded-[var(--cf-radius-xs)] border-0 bg-[var(--cf-toast-bg)] hover:bg-[var(--cf-danger)] text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>

            <div className="absolute bottom-2 right-2 px-1.5 h-[18px] rounded-[var(--cf-radius-xs)] bg-[var(--cf-toast-bg)]/80 text-[var(--cf-toast-text)] text-[10px] font-medium tabular-nums inline-flex items-center">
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
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  return (
    <div ref={containerRef} className="flex-1 min-h-0 overflow-y-auto divide-y divide-[var(--cf-hairline)]">
      {group.members.map((member) => {
        const menuOpen = openMenuId === member.id;
        return (
          <div
            key={member.id}
            onClick={() => onSelectCandidate(member.id)}
            onDoubleClick={() => onInspectLightbox(member)}
            className={`relative h-[64px] px-3.5 flex items-center gap-3 transition-colors ${
              menuOpen ? 'bg-[var(--cf-hover)]' : 'bg-transparent hover:bg-[var(--cf-hover)]'
            }`}
          >
            <Checkbox
              checked={member.selectedForRemoval}
              danger
              onChange={() => onToggleMemberSelection(group.id, member.id)}
              ariaLabel={`Toggle ${member.fileName} removal`}
            />

            <div className="w-[56px] h-[44px] rounded-[6px] bg-[var(--cf-tile)] border-0 overflow-hidden shrink-0">
              <SafeImage
                src={member.imageUrl}
                alt={member.fileName}
                className={`w-full h-full object-cover ${
                  member.selectedForRemoval ? 'opacity-65' : 'opacity-100'
                }`}
              />
            </div>

            <div className="flex-1 min-w-0 leading-tight">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`text-[10px] font-bold tracking-wider shrink-0 ${
                    member.selectedForRemoval ? 'text-[var(--cf-danger)]' : 'text-[var(--cf-accent)]'
                  }`}
                >
                  {member.selectedForRemoval ? 'REMOVE' : 'KEEP'}
                </span>
                <span className="text-[12.5px] font-semibold text-[var(--cf-text-strong)] truncate">
                  {member.fileName}
                </span>
              </div>

              <div className="mt-0.5 text-[11px] text-[var(--cf-text-muted)] truncate tabular-nums">
                {member.width}×{member.height} · {formatBytes(member.sizeBytes)} · {member.modifiedIso} · {member.fullPath}
              </div>
            </div>

            <div className="relative shrink-0">
              <IconButton
                variant="subtle"
                size="xs"
                active={menuOpen}
                aria-label={`More options for ${member.fileName}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenMenuId(menuOpen ? null : member.id);
                }}
              >
                <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
              </IconButton>

              {menuOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className={`absolute right-0 top-7 z-30 w-40 ${POPOVER_SURFACE} p-1`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuId(null);
                      onKeepOnlyMember(group.id, member.id);
                    }}
                    className="w-full h-7 px-2.5 text-left text-[12px] rounded-[var(--cf-radius-xs)] text-[var(--cf-modal-text)] hover:bg-[var(--cf-accent)] hover:text-white cursor-pointer transition-colors"
                  >
                    Keep only
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuId(null);
                      onInspectLightbox(member);
                    }}
                    className="w-full h-7 px-2.5 text-left text-[12px] rounded-[var(--cf-radius-xs)] text-[var(--cf-modal-text)] hover:bg-[var(--cf-accent)] hover:text-white cursor-pointer transition-colors"
                  >
                    Compare large
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuId(null);
                      onToggleMemberSelection(group.id, member.id);
                    }}
                    className="w-full h-7 px-2.5 text-left text-[12px] rounded-[var(--cf-radius-xs)] text-[var(--cf-danger)] hover:bg-[var(--cf-danger)] hover:text-white cursor-pointer transition-colors"
                  >
                    {member.selectedForRemoval ? 'Mark Keep' : 'Mark Remove'}
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
