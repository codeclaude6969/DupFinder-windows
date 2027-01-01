import { useEffect, useMemo, useRef, useState } from 'react';
import { BatchRecycleScope } from './components/BatchDeleteStrip';
import { CodeInspectorView } from './components/CodeInspectorView';
import { StudioModals } from './components/StudioModals';
import { ToastBanner, ToastBannerState } from './components/ToastBanner';
import { TopBar } from './components/TopBar';
import { ResultsStage } from './components/wizard/ResultsStage';
import { ScanningStage } from './components/wizard/ScanningStage';
import { WelcomeStage } from './components/wizard/WelcomeStage';
import {
  EXTRA_FOLDER_PRESETS,
  INITIAL_FOLDERS,
  INITIAL_GROUPS,
} from './data/mockScanData';
import { RUST_SOURCE_FILES, SLINT_SOURCE_FILES } from './data/sourceSnapshot';
import {
  AutoSelectRule,
  DuplicateGroup,
  GroupFilterTab,
  ImageMember,
  RecycledRecord,
  ResultsViewMode,
  ScanConfig,
  ScanFolder,
  ScanProgressState,
  SortOption,
  WizardStage,
  WorkspaceView,
} from './types/simulator';
import { computeBatchSectionStats, dismissGroupFromList, groupMatchesBatchScope, recycleScopedGroups } from './utils/batchHelpers';
import { applyAutoSelectRule, formatBytes } from './utils/format';
import { countWarningGroups, filterAndSortGroups } from './utils/groupFilter';
import { clearRecentFoldersStorage, loadRecentFolders, normalizePathKey, saveRecentFolders } from './utils/recentFolders';

export default function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>('simulator');
  const [wizardStage, setWizardStage] = useState<WizardStage>('welcome');
  const [resultsViewMode, setResultsViewMode] = useState<ResultsViewMode>('grid');
  const [folders, setFolders] = useState<ScanFolder[]>(() => loadRecentFolders(INITIAL_FOLDERS));
  const [extraIndex] = useState(0);

  const [config, setConfig] = useState<ScanConfig>({
    detectExact: true,
    detectSimilar: true,
    similarityThreshold: 88,
    skipCloudPlaceholders: true,
    skipReparsePoints: true,
    dedupeHardLinks: true,
    excludeSystemPaths: true,
  });

  const [groups, setGroups] = useState<DuplicateGroup[]>(INITIAL_GROUPS);
  const [recycledLog, setRecycledLog] = useState<RecycledRecord[]>([]);
  const [hasCompletedScan, setHasCompletedScan] = useState(true);
  const [filterTab, setFilterTab] = useState<GroupFilterTab>('all');
  const [sortBy, setSortBy] = useState<SortOption>('reclaimable');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGroupId, setActiveGroupId] = useState<string | null>(
    INITIAL_GROUPS[0]?.id ?? null
  );
  const [activeMemberId, setActiveMemberId] = useState<string | null>(
    INITIAL_GROUPS[0]?.members[1]?.id ?? null
  );
  const [showFoldersModal, setShowFoldersModal] = useState(false);
  const [showPickerModal, setShowPickerModal] = useState(false);
  const [showRecycleModal, setShowRecycleModal] = useState(false);
  const [recycleScope, setRecycleScope] = useState<BatchRecycleScope>('all');
  const [batchSelectedIds, setBatchSelectedIds] = useState<Set<string>>(new Set());
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [toast, setToast] = useState<ToastBannerState | null>(null);
  const [scanPreviewItems, setScanPreviewItems] = useState<ImageMember[]>([]);

  const [scanState, setScanState] = useState<ScanProgressState>({
    phase: 'complete',
    label: 'Ready · 4,490 files checked',
    currentFolder: 'C:\\Users\\Alex\\Pictures\\Trips',
    percent: 100,
    elapsedSecs: 0,
    scannedCount: 4490,
    foundBytes: 94_680_000,
    skippedCloud: 184,
    skippedReparse: 12,
  });

  const timersRef = useRef<number[]>([]);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => { saveRecentFolders(folders); }, [folders]);
  useEffect(() => () => { timersRef.current.forEach((id) => window.clearTimeout(id)); if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current); }, []);

  const clearScanTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const showToast = (title: string, detail: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ title, detail });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  const handleStartScan = () => {
    clearScanTimers();
    setActiveView('simulator');

    const enabledFolders = folders.filter((f) => f.enabled);
    const totalEnabledFiles = enabledFolders.reduce((acc, f) => acc + f.estimatedImages, 0);

    if (totalEnabledFiles === 0) {
      setWizardStage('welcome');
      showToast('Select photos or a folder', 'Add a folder or import images before scanning.');
      return;
    }

    const firstFolder = enabledFolders[0]?.path ?? 'C:\\Users\\Alex\\Pictures';
    const secondFolder = enabledFolders[1]?.path ?? firstFolder;
    const allPreviewMembers = INITIAL_GROUPS.flatMap((g) => g.members).slice(0, 9);

    setShowFoldersModal(false);
    setWizardStage('scanning');
    setScanPreviewItems([]);
    setScanState({
      phase: 'walking',
      label: 'Walking directories & skipping reparse points...',
      currentFolder: firstFolder,
      percent: 18.5,
      elapsedSecs: 1,
      scannedCount: Math.round(totalEnabledFiles * 0.14),
      foundBytes: 12_400_000,
      skippedCloud: config.skipCloudPlaceholders ? 184 : 0,
      skippedReparse: config.skipReparsePoints ? 12 : 0,
    });

    const t1 = window.setTimeout(() => {
      setScanPreviewItems(allPreviewMembers.slice(0, 4));
      setScanState((prev) => ({
        ...prev,
        phase: 'hashing',
        label: 'Computing partial & full BLAKE3 hashes...',
        currentFolder: secondFolder,
        percent: 54.2,
        elapsedSecs: 2,
        scannedCount: Math.round(totalEnabledFiles * 0.56),
        foundBytes: 48_900_000,
      }));
    }, 650);

    const t2 = window.setTimeout(() => {
      setScanPreviewItems(allPreviewMembers);
      setScanState((prev) => ({
        ...prev,
        phase: 'grouping',
        label: 'Clustering 64-bit perceptual dHash fingerprints...',
        currentFolder: secondFolder,
        percent: 87.37,
        elapsedSecs: 3,
        scannedCount: totalEnabledFiles,
        foundBytes: 94_680_000,
      }));
    }, 1300);

    const t3 = window.setTimeout(() => {
      setHasCompletedScan(true);
      setFilterTab('all');
      setScanState((prev) => ({
        ...prev,
        phase: 'complete',
        label: `Scan complete · ${totalEnabledFiles.toLocaleString()} images analyzed`,
        percent: 100,
        elapsedSecs: 4,
        scannedCount: totalEnabledFiles,
        foundBytes: 94_680_000,
      }));
      setWizardStage('results');
    }, 1950);

    timersRef.current = [t1, t2, t3];
  };

  const handleCancelScan = () => {
    clearScanTimers();
    setScanState((prev) => ({
      ...prev,
      phase: 'cancelled',
      label: 'Scan cancelled safely',
    }));
  };

  const handleToggleFolder = (id: string) => setFolders((prev) => prev.map((f) => (f.id === id ? { ...f, enabled: !f.enabled } : f)));
  const handleRemoveFolder = (id: string) => setFolders((prev) => prev.filter((f) => f.id !== id));
  const handleClearFolders = () => { setFolders([]); clearRecentFoldersStorage(); };
  const handlePickRecentPath = (folder: ScanFolder) => {
    const key = normalizePathKey(folder.path);
    setFolders((prev) => {
      const idx = prev.findIndex((f) => normalizePathKey(f.path) === key);
      if (idx >= 0) { const copy = [...prev]; const [hit] = copy.splice(idx, 1); return [{ ...hit, enabled: true }, ...copy]; }
      return [folder, ...prev];
    });
    showToast('Folder selected', folder.path);
  };
  const handleAddPresetFolder = () => setShowPickerModal(true);

  const handleSelectFolderFiles = (fileList: FileList) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    const rel = (files[0] as File & { webkitRelativePath?: string }).webkitRelativePath ?? '';
    const folderName = rel ? rel.split('/')[0] : 'Selected Folder';
    const imageCount = files.filter((f) => f.type.startsWith('image/')).length || files.length;
    const newFolder: ScanFolder = {
      id: `folder-${Date.now()}`,
      label: folderName,
      path: folderName,
      enabled: true,
      estimatedImages: imageCount,
      isCloudSynced: false,
      isFile: false,
    };
    setFolders((prev) => (prev.some((f) => f.path === newFolder.path) ? prev : [...prev, newFolder]));
    showToast('Folder added', `${folderName} · ${imageCount} files queued.`);
  };

  const handleImportImageFiles = (fileList: FileList) => {
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/') || !f.type);
    if (files.length === 0) return;
    const newItems: ScanFolder[] = files.map((file, idx) => ({
      id: `img-${Date.now()}-${idx}`,
      label: file.name,
      path: file.name,
      enabled: true,
      estimatedImages: 1,
      isCloudSynced: false,
      isFile: true,
    }));
    setFolders((prev) => {
      const existing = new Set(prev.map((f) => f.path));
      return [...prev, ...newItems.filter((item) => !existing.has(item.path))];
    });
    showToast(
      files.length === 1 ? 'Image added' : `${files.length} images added`,
      'Ready to scan for duplicates and similar photos.'
    );
  };

  const handleDropImport = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const items = Array.from(e.dataTransfer.files);
    if (items.length === 0) return;
    const isImg = (f: File) =>
      f.type.startsWith('image/') ||
      /\.(png|jpe?g|jpe|jfif|webp|avif|bmp|tiff?|gif|ico|tga|qoi|p[nbgp]m|pam|hdr)$/i.test(f.name);
    const newEntries: ScanFolder[] = items.map((file, idx) => {
      const label = file.name || `Dropped Item ${folders.length + idx + 1}`;
      const isFile = isImg(file);
      return { id: `dropped-${Date.now()}-${idx}`, label, path: label, enabled: true, estimatedImages: isFile ? 1 : 25, isCloudSynced: false, isFile };
    });
    setFolders((prev) => {
      const existing = new Set(prev.map((f) => f.path));
      return [...prev, ...newEntries.filter((item) => !existing.has(item.path))];
    });
    showToast(
      newEntries.length === 1 ? 'Item added' : `${newEntries.length} items added`,
      'Queued for scanning.'
    );
  };

  const handleToggleMemberSelection = (groupId: string, memberId: string) => {
    setGroups((prev) =>
      prev.map((g) =>
        g.id !== groupId
          ? g
          : {
              ...g,
              members: g.members.map((m) =>
                m.id === memberId ? { ...m, selectedForRemoval: !m.selectedForRemoval } : m
              ),
            }
      )
    );
  };

  const handleKeepOnlyMember = (groupId: string, keepId: string) => {
    setGroups((prev) =>
      prev.map((g) =>
        g.id !== groupId
          ? g
          : {
              ...g,
              members: g.members.map((m) => ({
                ...m,
                selectedForRemoval: m.id !== keepId,
              })),
            }
      )
    );
  };

  const handleApplyAutoSelect = (rule: AutoSelectRule) => {
    setGroups((prev) => applyAutoSelectRule(prev, rule, config.dedupeHardLinks));
  };

  const handleToggleBatchGroup = (groupId: string) => {
    setBatchSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const handleToggleAllVisibleBatch = (selectAll: boolean) => {
    setBatchSelectedIds((prev) => {
      const next = new Set(prev);
      for (const g of visibleGroups) {
        if (selectAll) next.add(g.id);
        else next.delete(g.id);
      }
      return next;
    });
  };
  const handleDismissGroup = (groupId: string) => {
    const res = dismissGroupFromList(groups, visibleGroups, groupId, activeGroup?.id ?? null);
    if (!res.removed) return;
    setGroups(res.nextGroups);
    setBatchSelectedIds((prev) => { const n = new Set(prev); n.delete(groupId); return n; });
    if (activeGroup?.id === groupId) { setActiveGroupId(res.nextActiveGroupId); setActiveMemberId(res.nextActiveMemberId); }
    showToast('Group removed from list', 'Your photos remain safe on disk.');
  };

  const openScopedRecycleModal = (scope: BatchRecycleScope) => {
    setRecycleScope(scope);
    setShowRecycleModal(true);
  };

  const handleConfirmRecycle = (excludeUnc: boolean) => {
    const { nextGroups, movedRecords } = recycleScopedGroups(
      groups,
      recycleScope,
      batchSelectedIds,
      excludeUnc
    );
    const totalMovedBytes = movedRecords.reduce((acc, r) => acc + r.member.sizeBytes, 0);
    setGroups(nextGroups);
    setBatchSelectedIds((prev) => {
      const validIds = new Set(nextGroups.map((g) => g.id));
      return new Set([...prev].filter((id) => validIds.has(id)));
    });
    setRecycledLog((prev) => [...movedRecords, ...prev]);
    setShowRecycleModal(false);

    if (nextGroups.length > 0) {
      setActiveGroupId(nextGroups[0].id);
      setActiveMemberId(nextGroups[0].members[1]?.id ?? nextGroups[0].members[0]?.id ?? null);
    } else {
      setActiveGroupId(null);
      setActiveMemberId(null);
    }

    if (movedRecords.length > 0) {
      showToast(
        `Moved ${movedRecords.length} file${movedRecords.length === 1 ? '' : 's'} to Recycle Bin`,
        `Reclaimed ${formatBytes(totalMovedBytes)} · Restorable from Windows Recycle Bin.`
      );
    }
  };

  const handleUndoRecycled = () => {
    setGroups(INITIAL_GROUPS);
    setRecycledLog([]);
    setBatchSelectedIds(new Set());
    setActiveGroupId(INITIAL_GROUPS[0]?.id ?? null);
    setActiveMemberId(INITIAL_GROUPS[0]?.members[1]?.id ?? null);
    showToast('Sample files restored', 'All recycled demo files returned to their groups.');
  };

  const warningGroupCount = useMemo(() => countWarningGroups(groups), [groups]);

  const visibleGroups = useMemo(
    () => filterAndSortGroups(groups, config, filterTab, searchQuery, sortBy),
    [groups, config, filterTab, searchQuery, sortBy]
  );

  const activeGroup = useMemo(
    () => visibleGroups.find((g) => g.id === activeGroupId) ?? visibleGroups[0] ?? null,
    [visibleGroups, activeGroupId]
  );

  const summary = useMemo(
    () => computeBatchSectionStats(groups, config, batchSelectedIds),
    [groups, config, batchSelectedIds]
  );

  const isScanning =
    scanState.phase === 'walking' ||
    scanState.phase === 'hashing' ||
    scanState.phase === 'grouping';

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragOver) setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDragOver(false);
      }}
      onDrop={handleDropImport}
      className="relative min-h-screen h-screen bg-[var(--cf-canvas)] text-[var(--cf-text-strong)] flex flex-col overflow-hidden"
    >
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        isScanning={isScanning}
        onStartScan={handleStartScan}
        onCancelScan={handleCancelScan}
      />

      {activeView === 'slint' ? (
        <CodeInspectorView
          title="Slint Production UI"
          subtitle="Production Slint 1.9 wizard & modular components"
          files={SLINT_SOURCE_FILES}
        />
      ) : activeView === 'rust' ? (
        <CodeInspectorView
          title="Rust Engine"
          subtitle="Scanner, BLAKE3, Hybrid AI & Recycle Bin safety"
          files={RUST_SOURCE_FILES}
        />
      ) : (
        <main className="flex-1 min-h-0 flex overflow-hidden">
          {wizardStage === 'welcome' || wizardStage === 'folders' ? (
            <WelcomeStage
              folders={folders}
              hasResults={hasCompletedScan && groups.length > 0}
              onSelectFolderFiles={handleSelectFolderFiles}
              onImportImageFiles={handleImportImageFiles}
              onRemoveFolder={handleRemoveFolder}
              onOpenFolders={() => setShowFoldersModal(true)}
              onOpenPicker={() => setShowPickerModal(true)}
              onOpenSettings={() => setShowSettingsModal(true)}
              onStartScan={handleStartScan}
              onViewResults={() => setWizardStage('results')}
            />
          ) : wizardStage === 'scanning' ? (
            <ScanningStage
              scanState={scanState}
              previewItems={scanPreviewItems}
              onCancelScan={handleCancelScan}
              onBack={() => setWizardStage('welcome')}
            />
          ) : (
            <ResultsStage
              groups={visibleGroups}
              totalUnfilteredGroups={summary.exactGroups + summary.similarGroups}
              activeGroup={activeGroup}
              activeMemberId={activeMemberId}
              warningGroupCount={warningGroupCount}
              similarityThreshold={config.similarityThreshold}
              filterTab={filterTab}
              sortBy={sortBy}
              searchQuery={searchQuery}
              batchSelectedIds={batchSelectedIds}
              summary={summary}
              viewMode={resultsViewMode}
              onViewModeChange={setResultsViewMode}
              onFilterTabChange={setFilterTab}
              onSortChange={setSortBy}
              onSearchChange={setSearchQuery}
              onClearFilters={() => { setFilterTab('all'); setSearchQuery(''); }}
              onApplyAutoSelect={handleApplyAutoSelect}
              onSelectGroup={(groupId) => {
                setActiveGroupId(groupId);
                const grp = visibleGroups.find((g) => g.id === groupId);
                if (grp) {
                  const fallbackCand =
                    grp.members.find((m) => m.selectedForRemoval) ??
                    grp.members[1] ??
                    grp.members[0];
                  setActiveMemberId(fallbackCand?.id ?? null);
                }
              }}
              onToggleBatchGroup={handleToggleBatchGroup}
              onToggleAllVisibleBatch={handleToggleAllVisibleBatch}
              onSelectCandidate={setActiveMemberId}
              onToggleMemberSelection={handleToggleMemberSelection}
              onKeepOnlyMember={handleKeepOnlyMember}
              onDismissGroup={handleDismissGroup}
              onRequestBatchDelete={openScopedRecycleModal}
              onOpenHistory={() => setShowFoldersModal(true)}
              onOpenSettings={() => setShowSettingsModal(true)}
              onNotify={showToast}
              onBack={() => setWizardStage('welcome')}
            />
          )}
        </main>
      )}

      <ToastBanner
        toast={toast}
        recycledCount={recycledLog.length}
        showRestorePill={wizardStage === 'results'}
        onRestore={handleUndoRecycled}
        onDismiss={() => setToast(null)}
      />

      <StudioModals
        showRecycleModal={showRecycleModal}
        recycleScope={recycleScope}
        checkedGroupCount={batchSelectedIds.size}
        scopedGroups={groups.filter((g) =>
          groupMatchesBatchScope(g, recycleScope, batchSelectedIds)
        )}
        onCloseRecycle={() => setShowRecycleModal(false)}
        onConfirmRecycle={handleConfirmRecycle}
        showSettingsModal={showSettingsModal}
        config={config}
        onUpdateConfig={(patch) => setConfig((prev) => ({ ...prev, ...patch }))}
        onResetDefaults={() => setConfig({
          detectExact: true, detectSimilar: true, similarityThreshold: 88, useOfflineAi: true,
          skipCloudPlaceholders: true, skipReparsePoints: true, dedupeHardLinks: true, excludeSystemPaths: true,
        })}
        onCloseSettings={() => setShowSettingsModal(false)}
        showFoldersModal={showFoldersModal}
        folders={folders}
        extraPresetsAvailable={extraIndex < EXTRA_FOLDER_PRESETS.length}
        isScanning={isScanning}
        onToggleFolder={handleToggleFolder}
        onRemoveFolder={handleRemoveFolder}
        onClearFolders={handleClearFolders}
        onAddPresetFolder={handleAddPresetFolder}
        onStartScan={handleStartScan}
        onCloseFolders={() => setShowFoldersModal(false)}
        showPickerModal={showPickerModal}
        onSelectFolderFiles={handleSelectFolderFiles}
        onImportImageFiles={handleImportImageFiles}
        onPickRecentPath={handlePickRecentPath}
        onClosePicker={() => setShowPickerModal(false)}
        isDragOver={isDragOver}
      />
    </div>
  );
}
