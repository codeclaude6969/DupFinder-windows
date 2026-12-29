import { BatchRecycleScope, SectionBatchStat } from '../components/BatchDeleteStrip';
import { DuplicateGroup, RecycledRecord, ScanConfig } from '../types/simulator';

export function groupMatchesBatchScope(
  group: DuplicateGroup,
  scope: BatchRecycleScope,
  batchSelectedIds: Set<string>
): boolean {
  if (scope === 'exact') return group.kind === 'exact';
  if (scope === 'similar') return group.kind === 'similar';
  if (scope === 'checked') return batchSelectedIds.has(group.id);
  return true;
}

export function computeBatchSectionStats(
  groups: DuplicateGroup[],
  config: ScanConfig,
  batchSelectedIds: Set<string>
) {
  const allStat: SectionBatchStat = { groups: 0, selectedFiles: 0, reclaimableBytes: 0 };
  const exactStat: SectionBatchStat = { groups: 0, selectedFiles: 0, reclaimableBytes: 0 };
  const similarStat: SectionBatchStat = { groups: 0, selectedFiles: 0, reclaimableBytes: 0 };
  const checkedStat: SectionBatchStat = { groups: 0, selectedFiles: 0, reclaimableBytes: 0 };

  for (const g of groups) {
    if (g.kind === 'exact' && !config.detectExact) continue;
    if (
      g.kind === 'similar' &&
      (!config.detectSimilar || g.similarityPct < config.similarityThreshold)
    ) {
      continue;
    }
    let files = 0;
    let bytes = 0;
    for (const m of g.members) {
      if (m.selectedForRemoval) {
        files += 1;
        if (!m.isHardLinkSibling) bytes += m.sizeBytes;
      }
    }
    allStat.groups += 1;
    allStat.selectedFiles += files;
    allStat.reclaimableBytes += bytes;
    const target = g.kind === 'exact' ? exactStat : similarStat;
    target.groups += 1;
    target.selectedFiles += files;
    target.reclaimableBytes += bytes;
    if (batchSelectedIds.has(g.id)) {
      checkedStat.groups += 1;
      checkedStat.selectedFiles += files;
      checkedStat.reclaimableBytes += bytes;
    }
  }

  return {
    exactGroups: exactStat.groups,
    similarGroups: similarStat.groups,
    selectedFiles: allStat.selectedFiles,
    reclaimableBytes: allStat.reclaimableBytes,
    allStat,
    exactStat,
    similarStat,
    checkedStat,
  };
}

export function recycleScopedGroups(
  groups: DuplicateGroup[],
  scope: BatchRecycleScope,
  batchSelectedIds: Set<string>,
  excludeUnc: boolean
): { nextGroups: DuplicateGroup[]; movedRecords: RecycledRecord[] } {
  const movedRecords: RecycledRecord[] = [];
  const nowLabel = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const nextGroups = groups
    .map((group) => {
      if (!groupMatchesBatchScope(group, scope, batchSelectedIds)) return group;
      const remainingMembers = group.members.filter((m) => {
        if (!m.selectedForRemoval) return true;
        if (excludeUnc && m.recycleSupport !== 'supported') return true;
        movedRecords.push({
          id: `${group.id}-${m.id}-${Date.now()}`,
          groupId: group.id,
          member: { ...m, selectedForRemoval: false },
          recycledAt: nowLabel,
        });
        return false;
      });
      return { ...group, members: remainingMembers };
    })
    .filter((g) => g.members.length > 1);

  return { nextGroups, movedRecords };
}

export function dismissGroupFromList(
  allGroups: DuplicateGroup[],
  visibleGroups: DuplicateGroup[],
  groupId: string,
  activeGroupId: string | null
): {
  nextGroups: DuplicateGroup[];
  nextActiveGroupId: string | null;
  nextActiveMemberId: string | null;
  removed: boolean;
} {
  const nextGroups = allGroups.filter((g) => g.id !== groupId);
  if (nextGroups.length === allGroups.length) {
    return {
      nextGroups: allGroups,
      nextActiveGroupId: activeGroupId,
      nextActiveMemberId: null,
      removed: false,
    };
  }
  if (activeGroupId !== groupId) {
    return {
      nextGroups,
      nextActiveGroupId: activeGroupId,
      nextActiveMemberId: null,
      removed: true,
    };
  }
  const prevIdx = visibleGroups.findIndex((g) => g.id === groupId);
  const remaining = visibleGroups.filter((g) => g.id !== groupId);
  const nextActive =
    remaining.length > 0
      ? remaining[Math.min(Math.max(prevIdx, 0), remaining.length - 1)]
      : null;
  const nextMember =
    nextActive?.members.find((m) => m.selectedForRemoval) ??
    nextActive?.members[1] ??
    nextActive?.members[0] ??
    null;
  return {
    nextGroups,
    nextActiveGroupId: nextActive?.id ?? null,
    nextActiveMemberId: nextMember?.id ?? null,
    removed: true,
  };
}
