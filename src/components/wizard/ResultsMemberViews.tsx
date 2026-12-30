import { RiCheckLine as Check, RiFullscreenLine as Maximize2, RiMoreFill as MoreHorizontal, RiDeleteBinLine as Trash2 } from '@remixicon/react';
import { useEffect, useRef, useState } from 'react';
import { POPOVER_SURFACE } from '../../theme/tokens';
import { DuplicateGroup, ImageMember } from '../../types/simulator';
import { formatBytes } from '../../utils/format';
import { SafeImage } from '../common';
import { ResultTag } from './ResultsControlBar';

interface MemberViewsProps {
  group: DuplicateGroup;
  groupIndex?: number;
  onSelectCandidate: (memberId: string) => void;
  onToggleMemberSelection: (groupId: string, memberId: string) => void;
  onInspectLightbox: (member: ImageMember) => void;
  onOpenInFolder?: (member: ImageMember) => void;
}

export function ResultsGridView({
  group,
  groupIndex = 0,
  onSelectCandidate,
  onToggleMemberSelection,
  onInspectLightbox,
  onOpenInFolder,
}: MemberViewsProps) {
  const [ctxMenu, setCtxMenu] = useState<{ member: ImageMember; x: number; y: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ctxMenu) return;
    const onClose = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setCtxMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCtxMenu(null);
    };
    const onScroll = () => setCtxMenu(null);
    document.addEventListener('mousedown', onClose);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onClose);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [ctxMenu]);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-[18px] pb-[84px]">
      <div className="flex items-baseline gap-2 mb-3.5">
        <h2 className="text-[20px] font-bold text-[var(--cf-res-text)] leading-tight">
          Group {groupIndex + 1}
        </h2>
        <span className="text-[13px] text-[var(--cf-res-text-muted)] tabular-nums">
          · {group.kind === 'exact' ? '100% match' : `${group.similarityPct}% match`}
        </span>
      </div>

      <div className="flex flex-wrap gap-4">
        {group.members.map((member) => (
          <div
            key={member.id}
            onClick={() => onToggleMemberSelection(group.id, member.id)}
            onDoubleClick={() => {
              onSelectCandidate(member.id);
              onInspectLightbox(member);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              const menuW = 168;
              const menuH = 136;
              setCtxMenu({
                member,
                x: Math.max(8, Math.min(e.clientX, window.innerWidth - menuW - 8)),
                y: Math.max(8, Math.min(e.clientY, window.innerHeight - menuH - 8)),
              });
            }}
            className={`group w-[300px] max-w-full rounded-[16px] bg-[var(--cf-res-surface)] p-2 flex flex-col cursor-pointer transition-colors ${
              member.selectedForRemoval
                ? 'border-2 border-[var(--cf-res-remove)]'
                : 'border border-[var(--cf-res-card-border)]'
            }`}
          >
            <div className="relative h-[340px] rounded-[10px] bg-[var(--cf-res-card)] overflow-hidden flex items-center justify-center">
              <SafeImage
                src={member.imageUrl}
                alt={member.fileName}
                className={`w-full h-full object-contain transition-opacity ${
                  member.selectedForRemoval ? 'opacity-70' : 'opacity-100'
                }`}
              />

              {member.width > 0 && member.height > 0 && (
                <div className="absolute top-2 left-2 px-1.5 h-[20px] rounded-[6px] bg-[var(--cf-toast-bg)]/90 text-white text-[10.5px] font-medium tabular-nums inline-flex items-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                  {member.width}×{member.height}
                </div>
              )}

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
                  className="w-[26px] h-[26px] rounded-[7px] bg-[var(--cf-toast-bg)]/90 hover:bg-[var(--cf-res-accent)] text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleMemberSelection(group.id, member.id);
                  }}
                  title="Toggle remove"
                  aria-label={`Toggle ${member.fileName}`}
                  className="w-[26px] h-[26px] rounded-[7px] bg-[var(--cf-toast-bg)]/90 hover:bg-[var(--cf-res-remove)] text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="pt-[10px] px-1 pb-0.5 flex items-center justify-between gap-2">
              <ResultTag isRemove={member.selectedForRemoval} />
              <span className="text-[11.5px] text-[var(--cf-res-text-muted)] tabular-nums truncate">
                {member.width > 0 && member.height > 0 ? `${member.width}×${member.height} · ` : ''}
                {formatBytes(member.sizeBytes)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {ctxMenu && (
        <div
          ref={menuRef}
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          onClick={(e) => e.stopPropagation()}
          className={`fixed z-50 w-[168px] ${POPOVER_SURFACE} p-1 flex flex-col gap-0.5`}
        >
          <button
            type="button"
            onClick={() => {
              const m = ctxMenu.member;
              setCtxMenu(null);
              onSelectCandidate(m.id);
              onInspectLightbox(m);
            }}
            className="w-full h-7 px-2.5 text-left text-[12px] rounded-[var(--cf-radius-xs)] text-[var(--cf-res-text)] hover:bg-[var(--cf-res-accent)] hover:text-white cursor-pointer transition-colors"
          >
            Open image
          </button>
          <button
            type="button"
            onClick={() => {
              const m = ctxMenu.member;
              setCtxMenu(null);
              onOpenInFolder?.(m);
            }}
            className="w-full h-7 px-2.5 text-left text-[12px] rounded-[var(--cf-radius-xs)] text-[var(--cf-res-text)] hover:bg-[var(--cf-res-accent)] hover:text-white cursor-pointer transition-colors"
          >
            Open in folder
          </button>
          <button
            type="button"
            onClick={() => {
              const m = ctxMenu.member;
              setCtxMenu(null);
              onSelectCandidate(m.id);
              onInspectLightbox(m);
            }}
            className="w-full h-7 px-2.5 text-left text-[12px] rounded-[var(--cf-radius-xs)] text-[var(--cf-res-text)] hover:bg-[var(--cf-res-accent)] hover:text-white cursor-pointer transition-colors"
          >
            Compare large
          </button>
          <div className="h-px bg-[var(--cf-modal-divider)] my-0.5" />
          <button
            type="button"
            onClick={() => {
              const m = ctxMenu.member;
              setCtxMenu(null);
              onToggleMemberSelection(group.id, m.id);
            }}
            className="w-full h-7 px-2.5 text-left text-[12px] rounded-[var(--cf-radius-xs)] text-[var(--cf-res-remove)] hover:bg-[var(--cf-res-remove)] hover:text-white cursor-pointer transition-colors"
          >
            {ctxMenu.member.selectedForRemoval ? 'Mark Keep' : 'Delete'}
          </button>
        </div>
      )}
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
    <div ref={containerRef} className="flex-1 min-h-0 overflow-y-auto px-4 pt-[18px] pb-[84px] flex flex-col gap-3">
      {group.members.map((member) => {
        const menuOpen = openMenuId === member.id;
        return (
          <div
            key={member.id}
            onClick={() => onSelectCandidate(member.id)}
            onDoubleClick={() => onInspectLightbox(member)}
            className={`relative p-3 rounded-[14px] flex items-center gap-[14px] transition-colors ${
              member.selectedForRemoval
                ? 'bg-[var(--cf-res-card-remove)]'
                : 'bg-[var(--cf-res-card)]'
            }`}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMemberSelection(group.id, member.id);
              }}
              aria-label={`Toggle ${member.fileName} removal`}
              className={`w-4 h-4 rounded-[4.5px] shrink-0 flex items-center justify-center cursor-pointer transition-colors ${
                member.selectedForRemoval
                  ? 'bg-[var(--cf-res-accent)] text-white border-0'
                  : 'bg-white border border-black/20 hover:border-[var(--cf-res-accent)] text-transparent'
              }`}
            >
              <Check className="w-2.5 h-2.5" aria-hidden="true" />
            </button>

            <div className="w-[60px] h-[60px] rounded-[10px] bg-white overflow-hidden shrink-0">
              <SafeImage
                src={member.imageUrl}
                alt={member.fileName}
                className={`w-full h-full object-cover ${
                  member.selectedForRemoval ? 'opacity-72' : 'opacity-100'
                }`}
              />
            </div>

            <div className="flex-1 min-w-0 flex flex-col gap-[5px]">
              <div className="flex items-center gap-2 min-w-0">
                <ResultTag isRemove={member.selectedForRemoval} />
                <span className="text-[13px] font-semibold text-[var(--cf-res-text)] truncate">
                  {member.fileName}
                </span>
              </div>

              <div className="text-[12px] text-[var(--cf-res-text-muted)] truncate tabular-nums">
                {member.width}×{member.height} · {formatBytes(member.sizeBytes)} · {member.modifiedIso} · {member.fullPath}
              </div>
            </div>

            <div className="relative shrink-0">
              <button
                type="button"
                aria-label={`More options for ${member.fileName}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenMenuId(menuOpen ? null : member.id);
                }}
                className="w-[30px] h-[30px] rounded-[8px] bg-[var(--cf-res-fill)] hover:bg-[var(--cf-res-fill-hover)] text-[var(--cf-res-text)] flex items-center justify-center cursor-pointer transition-colors"
              >
                <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
              </button>

              {menuOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className={`absolute right-0 top-9 z-30 w-40 ${POPOVER_SURFACE} p-1`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuId(null);
                      onKeepOnlyMember(group.id, member.id);
                    }}
                    className="w-full h-7 px-2.5 text-left text-[12px] rounded-[var(--cf-radius-xs)] text-[var(--cf-res-text)] hover:bg-[var(--cf-res-accent)] hover:text-white cursor-pointer transition-colors"
                  >
                    Keep only
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuId(null);
                      onInspectLightbox(member);
                    }}
                    className="w-full h-7 px-2.5 text-left text-[12px] rounded-[var(--cf-radius-xs)] text-[var(--cf-res-text)] hover:bg-[var(--cf-res-accent)] hover:text-white cursor-pointer transition-colors"
                  >
                    Compare large
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuId(null);
                      onToggleMemberSelection(group.id, member.id);
                    }}
                    className="w-full h-7 px-2.5 text-left text-[12px] rounded-[var(--cf-radius-xs)] text-[var(--cf-res-remove)] hover:bg-[var(--cf-res-remove)] hover:text-white cursor-pointer transition-colors"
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
