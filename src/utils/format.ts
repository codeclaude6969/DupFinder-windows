import { AutoSelectRule, DuplicateGroup, ImageMember } from '../types/simulator';

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function getGroupReclaimableBytes(group: DuplicateGroup): number {
  return group.members
    .filter((m) => m.selectedForRemoval && !m.isHardLinkSibling)
    .reduce((acc, m) => acc + m.sizeBytes, 0);
}

export function hasAllMembersSelected(group: DuplicateGroup): boolean {
  return (
    group.members.length > 0 &&
    group.members.every((m) => m.selectedForRemoval)
  );
}

export function getMemberResolutionPixels(member: ImageMember): number {
  return member.width * member.height;
}

export function applyAutoSelectRule(
  groups: DuplicateGroup[],
  rule: AutoSelectRule,
  dedupeHardLinks: boolean
): DuplicateGroup[] {
  return groups.map((group) => {
    if (rule === 'clear_all') {
      return {
        ...group,
        members: group.members.map((m) => ({ ...m, selectedForRemoval: false })),
      };
    }

    const sorted = [...group.members].sort((a, b) => {
      if (rule === 'keep_highest_resolution') {
        return getMemberResolutionPixels(b) - getMemberResolutionPixels(a);
      }
      if (rule === 'keep_oldest') return a.modifiedEpoch - b.modifiedEpoch;
      if (rule === 'keep_newest') return b.modifiedEpoch - a.modifiedEpoch;
      if (rule === 'keep_largest_file') return b.sizeBytes - a.sizeBytes;
      return 0;
    });
    const keepId = sorted[0]?.id;

    return {
      ...group,
      members: group.members.map((m) => ({
        ...m,
        selectedForRemoval:
          m.id !== keepId && !(dedupeHardLinks && m.isHardLinkSibling),
      })),
    };
  });
}
