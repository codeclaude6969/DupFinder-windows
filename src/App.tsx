import { FolderOpen, RotateCcw, Settings, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CodeInspectorView } from './components/CodeInspectorView';
import { Button } from './components/common';
import { ComparisonInspector } from './components/ComparisonInspector';
import { FoldersModal } from './components/FoldersModal';
import { GroupListPane } from './components/GroupListPane';
import { RecycleModal } from './components/RecycleModal';
import { SettingsModal } from './components/SettingsModal';
import { TopBar } from './components/TopBar';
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
  RecycledRecord,
  ScanConfig,
  ScanFolder,
  ScanProgressState,
  SortOption,
  WorkspaceView,
} from './types/simulator';
import {
  applyAutoSelectRule,
  formatBytes,
  getGroupReclaimableBytes,
  hasAllMembersSelected,
} from './utils/format';

export default function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>('simulator');
  const [folders, setFolders] = useState<ScanFolder[]>(INITIAL_FOLDERS);
  const [extraIndex, setExtraIndex] = useState(0);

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
  const [showRecycleModal, setShowRecycleModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  const [scanState, setScanState] = useState<ScanProgressState>({
    phase: 'complete',
    label: 'Ready · 4,490 files checked',
    percent: 100,
    scannedCount: 4490,
    skippedCloud: 184,
    skippedReparse: 12,
  });

  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const clearScanTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const handleStartScan = () => {
    clearScanTimers();
    setActiveView('simulator');

    const totalEnabledFiles = folders
      .filter((f) => f.enabled)
      .reduce((acc, f) => acc + f.estimatedImages, 0);

    if (totalEnabledFiles === 0) {
      setScanState({
        phase: 'complete',
        label: 'Add a folder to scan',
        percent: 0,
        scannedCount: 0,
        skippedCloud: 0,
        skippedReparse: 0,
      });
      setShowFoldersModal(true);
      return;
    }

    setScanState({
      phase: 'walking',
      label: 'Walking directories & skipping reparse points...',
      percent: 22,
      scannedCount: Math.round(totalEnabledFiles * 0.35),
      skippedCloud: config.skipCloudPlaceholders ? 184 : 0,
      skippedReparse: config.skipReparsePoints ? 12 : 0,
    });

    const t1 = window.setTimeout(() => {
      setScanState((prev) => ({
        ...prev,
        phase: 'hashing',
        label: 'Computing partial & full BLAKE3 hashes...',
        percent: 58,
        scannedCount: Math.round(totalEnabledFiles * 0.8),
      }));
    }, 450);

    const t2 = window.setTimeout(() => {
      setScanState((prev) => ({
        ...prev,
        phase: 'grouping',
        label: 'Clustering 64-bit perceptual dHash fingerprints...',
        percent: 86,
        scannedCount: totalEnabledFiles,
      }));
    }, 900);

    const t3 = window.setTimeout(() => {
      setScanState((prev) => ({
        ...prev,
        phase: 'complete',
        label: `Scan complete · ${totalEnabledFiles.toLocaleString()} images analyzed`,
        percent: 100,
        scannedCount: totalEnabledFiles,
      }));
    }, 1350);

    timersRef.current = [t1, t2, t3];
  };

  const handleCancelScan = () => {
    clearScanTimers();
    setScanState((prev) => ({ ...prev, phase: 'cancelled', label: 'Scan cancelled safely' }));
  };

  const handleToggleFolder = (id: string) => {
    setFolders((prev) => prev.map((f) => (f.id === id ? { ...f, enabled: !f.enabled } : f)));
  };

  const handleRemoveFolder = (id: string) => {
    setFolders((prev) => prev.filter((f) => f.id !== id));
  };

  const handleAddPresetFolder = () => {
    if (extraIndex >= EXTRA_FOLDER_PRESETS.length) return;
    setFolders((prev) => [...prev, EXTRA_FOLDER_PRESETS[extraIndex]]);
    setExtraIndex((i) => i + 1);
  };

  const handleDropImport = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const items = Array.from(e.dataTransfer.files);
    const droppedName = items[0]?.name;
    const label = droppedName
      ? droppedName.replace(/\.[^.]+$/, '') || 'Dropped Folder'
      : `Imported Folder ${folders.length + 1}`;
    const newFolder: ScanFolder = {
      id: `dropped-${Date.now()}`,
      label,
      path: `C:\\Users\\Demo\\${label}`,
      enabled: true,
      estimatedImages: Math.max(12, items.length * 25),
      isCloudSynced: false,
    };
    setFolders((prev) => (prev.some((f) => f.label === newFolder.label) ? prev : [...prev, newFolder]));
    setScanState((prev) => ({ ...prev, label: `Added ${label}` }));
  };

  const handleUpdateConfig = (patch: Partial<ScanConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleResetSimulator = () => {
    clearScanTimers();
    setFolders(INITIAL_FOLDERS);
    setExtraIndex(0);
    setGroups(INITIAL_GROUPS);
    setRecycledLog([]);
    setActiveGroupId(INITIAL_GROUPS[0]?.id ?? null);
    setActiveMemberId(INITIAL_GROUPS[0]?.members[1]?.id ?? null);
    setScanState({
      phase: 'complete',
      label: 'Sample library restored · Ready',
      percent: 100,
      scannedCount: 4490,
      skippedCloud: 184,
      skippedReparse: 12,
    });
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

  const handleApplyAutoSelect = (rule: AutoSelectRule) => {
    setGroups((prev) => applyAutoSelectRule(prev, rule, config.dedupeHardLinks));
  };

  const handleConfirmRecycle = (excludeUnc: boolean) => {
    const movedRecords: RecycledRecord[] = [];
    const nowLabel = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const nextGroups = groups
      .map((group) => {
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

    setGroups(nextGroups);
    setRecycledLog((prev) => [...movedRecords, ...prev]);
    setShowRecycleModal(false);

    if (nextGroups.length > 0) {
      setActiveGroupId(nextGroups[0].id);
      setActiveMemberId(nextGroups[0].members[1]?.id ?? nextGroups[0].members[0]?.id ?? null);
    } else {
      setActiveGroupId(null);
      setActiveMemberId(null);
    }
  };

  const handleUndoRecycled = () => {
    setGroups(INITIAL_GROUPS);
    setRecycledLog([]);
    setActiveGroupId(INITIAL_GROUPS[0]?.id ?? null);
    setActiveMemberId(INITIAL_GROUPS[0]?.members[1]?.id ?? null);
  };

  const visibleGroups = useMemo(() => {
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
            hasAllMembersSelected(g) ||
            g.members.some((m) => m.recycleSupport !== 'supported');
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
  }, [groups, config, filterTab, searchQuery, sortBy]);

  const activeGroup = useMemo(
    () => visibleGroups.find((g) => g.id === activeGroupId) ?? visibleGroups[0] ?? null,
    [visibleGroups, activeGroupId]
  );

  const summary = useMemo(() => {
    let exactGroups = 0;
    let similarGroups = 0;
    let selectedFiles = 0;
    let reclaimableBytes = 0;

    for (const g of visibleGroups) {
      if (g.kind === 'exact') exactGroups += 1;
      else similarGroups += 1;

      for (const m of g.members) {
        if (m.selectedForRemoval) {
          selectedFiles += 1;
          if (!m.isHardLinkSibling) {
            reclaimableBytes += m.sizeBytes;
          }
        }
      }
    }

    return { exactGroups, similarGroups, selectedFiles, reclaimableBytes };
  }, [visibleGroups]);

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
      className="relative min-h-screen h-screen bg-[#F4F5F7] text-[#0B0F19] flex flex-col overflow-hidden"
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
          subtitle="Production Slint 1.9 components"
          files={SLINT_SOURCE_FILES}
        />
      ) : activeView === 'rust' ? (
        <CodeInspectorView
          title="Rust Engine"
          subtitle="Scanner, BLAKE3, Hybrid AI & Recycle Bin safety"
          files={RUST_SOURCE_FILES}
        />
      ) : (
        <main className="flex-1 min-h-0 flex flex-col">
          {/* Workspace Utility Toolbar */}
          <div className="px-6 py-2.5 bg-[#F4F5F7] border-b border-[#E6E8EE] flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-2.5 text-xs text-[#475467] tabular-nums flex-wrap">
              <span className="font-semibold text-[#0B0F19]">
                {summary.exactGroups} Exact · {summary.similarGroups} Similar
              </span>
              <span aria-hidden="true">·</span>
              <span>{scanState.label}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowFoldersModal(true)}
                aria-label="Manage scan folders"
                icon={<FolderOpen className="w-3.5 h-3.5 text-[#2563EB]" aria-hidden="true" />}
              >
                Folders ({folders.length})
              </Button>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowSettingsModal(true)}
                aria-label="Open scan and safety settings"
                icon={<Settings className="w-3.5 h-3.5 text-[#475467]" aria-hidden="true" />}
              >
                Settings
              </Button>

              <Button variant="subtle" size="sm" onClick={handleResetSimulator}>
                Reset
              </Button>

              {recycledLog.length > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleUndoRecycled}
                  icon={<RotateCcw className="w-3.5 h-3.5 text-[#2563EB]" aria-hidden="true" />}
                >
                  Restore ({recycledLog.length})
                </Button>
              )}

              <Button
                variant="soft-danger"
                size="sm"
                disabled={summary.selectedFiles === 0}
                onClick={() => setShowRecycleModal(true)}
                icon={<Trash2 className="w-3.5 h-3.5" aria-hidden="true" />}
                className="tabular-nums"
              >
                {summary.selectedFiles > 0
                  ? `Recycle (${summary.selectedFiles}) · ${formatBytes(summary.reclaimableBytes)}`
                  : 'Recycle'}
              </Button>
            </div>
          </div>

          {isScanning && (
            <div className="h-[2px] bg-[#E6E8EE] w-full overflow-hidden">
              <div
                className="h-full bg-[#2563EB] transition-all duration-300"
                style={{ width: `${scanState.percent}%` }}
              />
            </div>
          )}

          {/* 2-Pane Studio Workspace */}
          <div className="flex-1 min-h-0 p-3 flex gap-3 overflow-hidden">
            <GroupListPane
              groups={visibleGroups}
              activeGroupId={activeGroup?.id ?? null}
              activeMemberId={activeMemberId}
              filterTab={filterTab}
              sortBy={sortBy}
              searchQuery={searchQuery}
              onFilterTabChange={setFilterTab}
              onSortChange={setSortBy}
              onSearchChange={setSearchQuery}
              onSelectGroup={(groupId, memberId) => {
                setActiveGroupId(groupId);
                if (memberId) {
                  setActiveMemberId(memberId);
                } else {
                  const grp = visibleGroups.find((g) => g.id === groupId);
                  if (grp) {
                    const fallbackCand =
                      grp.members.find((m) => m.selectedForRemoval) ??
                      grp.members[1] ??
                      grp.members[0];
                    setActiveMemberId(fallbackCand?.id ?? null);
                  }
                }
              }}
              onToggleMemberSelection={handleToggleMemberSelection}
              onApplyAutoSelect={handleApplyAutoSelect}
            />

            <ComparisonInspector
              group={activeGroup}
              focusedMemberId={activeMemberId}
              onSelectCandidate={(memberId) => setActiveMemberId(memberId)}
            />
          </div>
        </main>
      )}

      <RecycleModal
        isOpen={showRecycleModal}
        groups={visibleGroups}
        onClose={() => setShowRecycleModal(false)}
        onConfirmRecycle={handleConfirmRecycle}
      />

      <SettingsModal
        isOpen={showSettingsModal}
        config={config}
        onUpdateConfig={handleUpdateConfig}
        onResetDefaults={() =>
          setConfig({
            detectExact: true,
            detectSimilar: true,
            similarityThreshold: 88,
            skipCloudPlaceholders: true,
            skipReparsePoints: true,
            dedupeHardLinks: true,
            excludeSystemPaths: true,
          })
        }
        onClose={() => setShowSettingsModal(false)}
      />

      <FoldersModal
        isOpen={showFoldersModal}
        folders={folders}
        extraPresetsAvailable={extraIndex < EXTRA_FOLDER_PRESETS.length}
        isScanning={isScanning}
        onToggleFolder={handleToggleFolder}
        onRemoveFolder={handleRemoveFolder}
        onAddPresetFolder={handleAddPresetFolder}
        onStartScan={handleStartScan}
        onClose={() => setShowFoldersModal(false)}
      />

      {isDragOver && (
        <div className="fixed inset-0 z-50 bg-[#F4F5F7]/85 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
          <div className="px-10 py-8 rounded-[14px] bg-white border-2 border-dashed border-[#2563EB] shadow-xl text-center">
            <p className="text-base font-bold text-[#2563EB]">Drop to Add Folders</p>
            <p className="text-xs text-[#475467] mt-1">
              Folders or image files will be added to your scan list
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
