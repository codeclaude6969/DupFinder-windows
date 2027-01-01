import {
  RiArrowLeftSLine as BackIcon,
  RiCloseLine as CloseIcon,
  RiFolderFill as SolidFolderIcon,
  RiFolderLine as FolderIcon,
  RiImageLine as ImageIcon,
  RiSearchLine as SearchIcon,
} from '@remixicon/react';
import { useMemo, useRef, useState } from 'react';
import { ScanFolder } from '../types/simulator';
import { FlatModal, ModalButton } from './common';

interface FilePickerModalProps {
  isOpen: boolean;
  recentFolders: ScanFolder[];
  onSelectFolderFiles: (files: FileList) => void;
  onImportImageFiles: (files: FileList) => void;
  onPickRecentPath: (folder: ScanFolder) => void;
  onRemoveRecent: (id: string) => void;
  onClose: () => void;
}

interface VirtualNode {
  name: string;
  path: string;
  isDir: boolean;
  sizeLabel: string;
}

const VIRTUAL_TREE: Record<string, VirtualNode[]> = {
  'C:\\Users\\Alex\\Pictures': [
    { name: 'Vacations', path: 'C:\\Users\\Alex\\Pictures\\Vacations', isDir: true, sizeLabel: 'Folder' },
    { name: 'Portraits', path: 'C:\\Users\\Alex\\Pictures\\Portraits', isDir: true, sizeLabel: 'Folder' },
    { name: 'Screenshots', path: 'C:\\Users\\Alex\\Pictures\\Screenshots', isDir: true, sizeLabel: 'Folder' },
    { name: 'IMG_2026_01.jpg', path: 'C:\\Users\\Alex\\Pictures\\IMG_2026_01.jpg', isDir: false, sizeLabel: '3.2 MB' },
    { name: 'cover_shot.png', path: 'C:\\Users\\Alex\\Pictures\\cover_shot.png', isDir: false, sizeLabel: '4.8 MB' },
  ],
  'C:\\Users\\Alex\\Downloads': [
    { name: 'Camera Exports', path: 'C:\\Users\\Alex\\Downloads\\Camera Exports', isDir: true, sizeLabel: 'Folder' },
    { name: 'sample_dup.png', path: 'C:\\Users\\Alex\\Downloads\\sample_dup.png', isDir: false, sizeLabel: '2.1 MB' },
  ],
  'C:\\Users\\Alex\\Desktop': [
    { name: 'Project Assets', path: 'C:\\Users\\Alex\\Desktop\\Project Assets', isDir: true, sizeLabel: 'Folder' },
  ],
  'D:\\Photos': [
    { name: '2025 Archive', path: 'D:\\Photos\\2025 Archive', isDir: true, sizeLabel: 'Folder' },
    { name: 'RAW Backups', path: 'D:\\Photos\\RAW Backups', isDir: true, sizeLabel: 'Folder' },
  ],
};

const QUICK_PLACES = [
  { label: 'Pictures', path: 'C:\\Users\\Alex\\Pictures', isDrive: false },
  { label: 'Downloads', path: 'C:\\Users\\Alex\\Downloads', isDrive: false },
  { label: 'Desktop', path: 'C:\\Users\\Alex\\Desktop', isDrive: false },
  { label: 'D:\\Photos', path: 'D:\\Photos', isDrive: true },
];

export function FilePickerModal({
  isOpen,
  recentFolders,
  onSelectFolderFiles,
  onImportImageFiles,
  onPickRecentPath,
  onRemoveRecent,
  onClose,
}: FilePickerModalProps) {
  const [mode, setMode] = useState<'folder' | 'image'>('folder');
  const [currentPath, setCurrentPath] = useState('C:\\Users\\Alex\\Pictures');
  const [history, setHistory] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const entries = useMemo(() => {
    const raw = VIRTUAL_TREE[currentPath] ?? [];
    const q = search.trim().toLowerCase();
    return raw.filter((item) => {
      if (mode === 'folder' && !item.isDir) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [currentPath, mode, search]);

  if (!isOpen) return null;

  const navigate = (next: string) => {
    if (next !== currentPath) {
      setHistory((prev) => [...prev.slice(-20), currentPath]);
    }
    setCurrentPath(next);
    setSelectedPath(null);
  };

  const goBack = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setCurrentPath(prev);
    setSelectedPath(null);
  };

  const goUp = () => {
    const trimmed = currentPath.replace(/[\\/]+$/, '');
    const idx = Math.max(trimmed.lastIndexOf('\\'), trimmed.lastIndexOf('/'));
    if (idx > 2) navigate(trimmed.slice(0, idx));
  };

  const handleConfirm = () => {
    const target = selectedPath ?? currentPath;
    const name = target.split(/[\\/]/).filter(Boolean).pop() ?? target;
    onPickRecentPath({
      id: `picked-${Date.now()}`,
      label: name,
      path: target,
      enabled: true,
      estimatedImages: 120,
      isCloudSynced: target.toLowerCase().includes('onedrive'),
      isFile: mode === 'image',
    });
    onClose();
  };

  return (
    <FlatModal
      isOpen={isOpen}
      title={mode === 'image' ? 'Select Images' : 'Select Folder'}
      titleId="file-picker-modal-title"
      onClose={onClose}
      maxWidthClass="max-w-[780px]"
      showCloseButton
      footer={
        <div className="w-full flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                mode === 'folder' ? folderInputRef.current?.click() : imageInputRef.current?.click()
              }
              className="h-[34px] px-3 rounded-[8px] bg-[var(--cf-res-fill)] hover:bg-[var(--cf-res-fill-hover)] text-[12.5px] font-medium text-[var(--cf-res-text)] cursor-pointer transition-colors"
            >
              Browse local...
            </button>
            <div className="h-[30px] p-[2px] rounded-[9px] bg-[var(--cf-res-fill)] inline-flex items-center gap-[2px]">
              <button
                type="button"
                onClick={() => setMode('folder')}
                className={`h-[26px] px-2.5 rounded-[7px] text-[12px] cursor-pointer transition-colors ${
                  mode === 'folder'
                    ? 'bg-white text-[var(--cf-res-text)] font-medium shadow-[0_1px_2px_rgba(0,0,0,0.12)]'
                    : 'text-[var(--cf-res-text-muted)]'
                }`}
              >
                Folders
              </button>
              <button
                type="button"
                onClick={() => setMode('image')}
                className={`h-[26px] px-2.5 rounded-[7px] text-[12px] cursor-pointer transition-colors ${
                  mode === 'image'
                    ? 'bg-white text-[var(--cf-res-text)] font-medium shadow-[0_1px_2px_rgba(0,0,0,0.12)]'
                    : 'text-[var(--cf-res-text-muted)]'
                }`}
              >
                Images
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ModalButton tone="neutral" onClick={onClose}>
              Cancel
            </ModalButton>
            <ModalButton tone="primary" onClick={handleConfirm}>
              {mode === 'image' ? 'Add Selected' : 'Select Folder'}
            </ModalButton>
          </div>
        </div>
      }
    >
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            onSelectFolderFiles(e.target.files);
            onClose();
          }
          e.target.value = '';
        }}
      />
      <input
        ref={imageInputRef}
        type="file"
        multiple
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            onImportImageFiles(e.target.files);
            onClose();
          }
          e.target.value = '';
        }}
      />

      <div className="flex flex-col border border-[var(--cf-res-line)] rounded-[12px] overflow-hidden bg-white">
        {/* Nav + Path + Search */}
        <div className="h-[46px] px-3 border-b border-[var(--cf-res-line)] flex items-center gap-2 bg-[var(--cf-res-surface)]">
          <button
            type="button"
            disabled={history.length === 0}
            onClick={goBack}
            aria-label="Back"
            className="w-[30px] h-[30px] rounded-[8px] bg-[var(--cf-res-fill)] hover:bg-[var(--cf-res-fill-hover)] disabled:opacity-40 flex items-center justify-center cursor-pointer shrink-0"
          >
            <BackIcon className="w-4 h-4 text-[var(--cf-res-icon)]" />
          </button>
          <button
            type="button"
            onClick={goUp}
            className="h-[30px] px-2.5 rounded-[8px] bg-[var(--cf-res-fill)] hover:bg-[var(--cf-res-fill-hover)] text-[12px] font-medium text-[var(--cf-res-text)] cursor-pointer shrink-0"
          >
            Up
          </button>
          <div className="flex-1 min-w-0 h-[30px] px-2.5 rounded-[8px] border border-[var(--cf-res-line)] bg-[var(--cf-res-card)] flex items-center gap-1.5">
            <FolderIcon className="w-3.5 h-3.5 text-[var(--cf-res-text-muted)] shrink-0" />
            <input
              type="text"
              value={currentPath}
              onChange={(e) => setCurrentPath(e.target.value)}
              aria-label="Current path"
              className="flex-1 min-w-0 bg-transparent text-[12px] text-[var(--cf-res-text)] outline-none"
            />
          </div>
          <div className="w-[160px] h-[30px] px-2.5 rounded-[8px] border border-[var(--cf-res-line)] bg-[var(--cf-res-card)] flex items-center gap-1.5 shrink-0">
            <SearchIcon className="w-3.5 h-3.5 text-[var(--cf-res-text-muted)] shrink-0" />
            <input
              type="text"
              value={search}
              placeholder="Search..."
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search folder entries"
              className="flex-1 min-w-0 bg-transparent text-[12px] text-[var(--cf-res-text)] outline-none placeholder:text-[var(--cf-res-text-muted)]"
            />
          </div>
        </div>

        {/* Sidebar + Content */}
        <div className="h-[290px] flex">
          <aside className="w-[188px] shrink-0 bg-[var(--cf-res-sidebar)] border-r border-[var(--cf-res-line)] p-2.5 overflow-y-auto flex flex-col gap-1">
            <span className="px-2 pb-0.5 text-[10.5px] font-bold text-[var(--cf-res-text-muted)] uppercase">
              Places
            </span>
            {QUICK_PLACES.map((p) => (
              <button
                key={p.path}
                type="button"
                onClick={() => navigate(p.path)}
                className={`h-[30px] px-2 rounded-[7px] flex items-center gap-2 text-[12px] cursor-pointer transition-colors ${
                  currentPath === p.path
                    ? 'bg-[var(--cf-res-accent)] text-white font-semibold'
                    : 'text-[var(--cf-res-text)] hover:bg-[var(--cf-res-fill)] font-medium'
                }`}
              >
                <SolidFolderIcon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    currentPath === p.path ? 'text-white' : p.isDrive ? 'text-[var(--cf-res-text-muted)]' : 'text-[var(--cf-res-accent)]'
                  }`}
                />
                <span className="truncate">{p.label}</span>
              </button>
            ))}

            {recentFolders.length > 0 && (
              <>
                <span className="px-2 pt-2.5 pb-0.5 text-[10.5px] font-bold text-[var(--cf-res-text-muted)] uppercase">
                  Recent
                </span>
                {recentFolders.map((rf) => (
                  <div
                    key={rf.id}
                    onClick={() => navigate(rf.path)}
                    className={`group h-[30px] pl-2 pr-1 rounded-[7px] flex items-center gap-1.5 text-[12px] cursor-pointer transition-colors ${
                      currentPath === rf.path
                        ? 'bg-[var(--cf-res-accent)] text-white'
                        : 'text-[var(--cf-res-text)] hover:bg-[var(--cf-res-fill)]'
                    }`}
                  >
                    <FolderIcon
                      className={`w-3 h-3 shrink-0 ${
                        currentPath === rf.path ? 'text-white' : 'text-[var(--cf-res-text-muted)]'
                      }`}
                    />
                    <span className="flex-1 min-w-0 truncate">{rf.label}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveRecent(rf.id);
                      }}
                      aria-label={`Remove ${rf.label}`}
                      className="w-5 h-5 rounded-[5px] flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-black/10 transition-opacity cursor-pointer"
                    >
                      <CloseIcon className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </>
            )}
          </aside>

          <div className="flex-1 min-w-0 overflow-y-auto p-2 flex flex-col gap-0.5">
            {entries.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-[12.5px] text-[var(--cf-res-text-muted)]">
                {search ? 'No matching items' : 'Click "Browse local..." to pick any real folder from your device.'}
              </div>
            ) : (
              entries.map((entry) => {
                const isSel = selectedPath === entry.path;
                return (
                  <button
                    key={entry.path}
                    type="button"
                    onClick={() => setSelectedPath(entry.path)}
                    onDoubleClick={() => {
                      if (entry.isDir) navigate(entry.path);
                      else {
                        setSelectedPath(entry.path);
                        handleConfirm();
                      }
                    }}
                    className={`h-[32px] px-2.5 rounded-[7px] flex items-center gap-2 text-left cursor-pointer transition-colors ${
                      isSel ? 'bg-[#0066D6]/10 font-semibold' : 'hover:bg-[var(--cf-res-card)]'
                    }`}
                  >
                    {entry.isDir ? (
                      <SolidFolderIcon className="w-3.5 h-3.5 text-[var(--cf-res-accent)] shrink-0" />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5 text-[var(--cf-res-text-muted)] shrink-0" />
                    )}
                    <span className="flex-1 min-w-0 text-[12.5px] text-[var(--cf-res-text)] truncate">
                      {entry.name}
                    </span>
                    <span className="text-[11px] text-[var(--cf-res-text-muted)] shrink-0 tabular-nums">
                      {entry.sizeLabel}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </FlatModal>
  );
}
