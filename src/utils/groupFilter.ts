import { DuplicateGroup, GroupFilterTab, ScanConfig, SortOption } from '../types/simulator';
import { getGroupReclaimableBytes, hasAllMembersSelected } from './format';

export function countWarningGroups(groups: DuplicateGroup[]): number {
  return groups.filter(
    (g) => hasAllMembersSelected(g) || g.members.some((m) => m.recycleSupport !== 'supported')
  ).length;
}

export function filterAndSortGroups(
  groups: DuplicateGroup[],
  config: ScanConfig,
  filterTab: GroupFilterTab,
  searchQuery: string,
  sortBy: SortOption
): DuplicateGroup[] {
  const q = searchQuery.trim().toLowerCase();

  return groups
    .filter((g) => {
      if (g.kind === 'exact' && !config.detectExact) return false;
      if (g.kind === 'similar') {
        if (!config.detectSimilar) return false;
        if (g.similarityPct < config.similarityThreshold) return false;
      }

      if (filterTab === 'exact' && g.kind !== 'exact') return false;
      if (filterTab === 'similar' && g.kind !== 'similar') return false;
      if (filterTab === 'warnings') {
        const hasWarn =
          hasAllMembersSelected(g) || g.members.some((m) => m.recycleSupport !== 'supported');
        if (!hasWarn) return false;
      }

      if (q) {
        const matchesQuery =
          g.title.toLowerCase().includes(q) ||
          g.members.some((m) => m.fullPath.toLowerCase().includes(q));
        if (!matchesQuery) return false;
      }

      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'reclaimable') {
        return getGroupReclaimableBytes(b) - getGroupReclaimableBytes(a);
      }
      if (sortBy === 'similarity') {
        return b.similarityPct - a.similarityPct;
      }
      return b.members.length - a.members.length;
    });
}
