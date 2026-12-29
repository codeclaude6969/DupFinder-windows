import { RiFolderLine as Folder, RiImageLine as ImageIcon } from '@remixicon/react';

interface SourceIconProps {
  isFile?: boolean;
  className?: string;
}

export function SourceIcon({
  isFile = false,
  className = 'w-3.5 h-3.5 shrink-0 text-[var(--cf-accent)]',
}: SourceIconProps) {
  const Icon = isFile ? ImageIcon : Folder;
  return <Icon className={className} aria-hidden="true" />;
}
