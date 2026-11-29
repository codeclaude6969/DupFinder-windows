import { DuplicateGroup, ImageMember } from '../types/simulator';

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
