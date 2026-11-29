import { RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CodeInspectorView } from './components/CodeInspectorView';
import { ComparisonInspector } from './components/ComparisonInspector';
import { GroupListPane } from './components/GroupListPane';
import { RecycleModal } from './components/RecycleModal';
import { SettingsModal } from './components/SettingsModal';
import { SidebarControls } from './components/SidebarControls';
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
  formatBytes,
  getGroupReclaimableBytes,
  getMemberResolutionPixels,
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
  const [showRecycleModal, setShowRecycleModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  const [scanState, setScanState] = useState<ScanProgressState>({
    phase: 'complete',
    label: 'Simulated scan complete · 4,490 files checked',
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
        label: 'Select at least one folder to scan',
        percent: 0,
        scannedCount: 0,
        skippedCloud: 0,
        skippedReparse: 0,
      });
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
    setScanState((prev) => ({
      ...prev,
      phase: 'cancelled',
      label: 'Scan cancelled safely',
    }));
  };

  const handleToggleFolder = (id: string) => {
    setFolders((prev) =>
      prev.map((f) => (f.id === id ? { ...f, enabled: !f.enabled } : f))
    );
  };

  const handleAddPresetFolder = () => {
    if (extraIndex >= EXTRA_FOLDER_PRESETS.length) return;
    const next = EXTRA_FOLDER_PRESETS[extraIndex];
    setFolders((prev) => [...prev, next]);
    setExtraIndex((i) => i + 1);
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
      prev.map((g) => {
        if (g.id !== groupId) return g;
        return {
          ...g,
          members: g.members.map((m) =>
            m.id === memberId
              ? { ...m, selectedForRemoval: !m.selectedForRemoval }
              : m
          ),
        };
      })
    );
  };

  const handleApplyAutoSelect = (rule: AutoSelectRule) => {
    setGroups((prev) =>
      prev.map((group) => {
        if (rule === 'clear_all') {
          return {
            ...group,
            members: group.members.map((m) => ({
              ...m,
              selectedForRemoval: false,
            })),
          };
        }

        let keepId = group.members[0]?.id;
        if (rule === 'keep_highest_resolution') {
          keepId = [...group.members].sort(
            (a, b) => getMemberResolutionPixels(b) - getMemberResolutionPixels(a)
          )[0]?.id;
        } else if (rule === 'keep_oldest') {
          keepId = [...group.members].sort(
            (a, b) => a.modifiedEpoch - b.modifiedEpoch
          )[0]?.id;
        } else if (rule === 'keep_newest') {
          keepId = [...group.members].sort(
            (a, b) => b.modifiedEpoch - a.modifiedEpoch
          )[0]?.id;
        } else if (rule === 'keep_largest_file') {
          keepId = [...group.members].sort(
            (a, b) => b.sizeBytes - a.sizeBytes
          )[0]?.id;
        }

        return {
          ...group,
          members: group.members.map((m) => ({
            ...m,
            selectedForRemoval:
              m.id !== keepId && !(config.dedupeHardLinks && m.isHardLinkSibling),
          })),
        };
      })
    );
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

  // Apply live detection & threshold filters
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

  // Totals across visible groups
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
    <div className="min-h-screen h-screen bg-[#F6F7F9] text-[#111827] flex flex-col overflow-hidden">
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        isScanning={isScanning}
        onStartScan={handleStartScan}
        onCancelScan={handleCancelScan}
        onOpenSettings={() => setShowSettingsModal(true)}
      />

      {activeView === 'slint' ? (
        <CodeInspectorView
          title="Slint Production UI & Light Theme Tokens"
          subtitle="Production Slint 1.9 files compiled via build.rs with fluent-light styling"
          files={SLINT_SOURCE_FILES}
        />
      ) : activeView === 'rust' ? (
        <CodeInspectorView
          title="Rust Scanning, Hashing & Safety Engine"
          subtitle="Windows-aware filesystem traversal, BLAKE3 exact verification, 64-bit dHash, and Recycle Bin guards"
          files={RUST_SOURCE_FILES}
        />
      ) : (
        <main className="flex-1 min-h-0 flex flex-col">
          {/* Sub-Toolbar Summary Strip */}
          <div className="px-6 py-2.5 bg-[#F6F7F9] border-b border-[#E2E6EC] flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3 text-xs text-[#4B5563] tabular-nums flex-wrap">
              <span className="font-semibold text-[#111827]">
                {visibleGroups.length} groups
              </span>
              <span aria-hidden="true">·</span>
              <span>{summary.exactGroups} exact</span>
              <span aria-hidden="true">·</span>
              <span>{summary.similarGroups} similar (≥{config.similarityThreshold}%)</span>
              <span aria-hidden="true">·</span>
              <span>{scanState.label}</span>
              {config.skipCloudPlaceholders && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{scanState.skippedCloud} cloud placeholders skipped</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {recycledLog.length > 0 && (
                <button
                  type="button"
                  onClick={handleUndoRecycled}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F6CBD] bg-white border border-[#E2E6EC] rounded-md hover:bg-[#EAF3FC] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Restore {recycledLog.length} Recycled
                </button>
              )}

              <button
                type="button"
                disabled={summary.selectedFiles === 0}
                onClick={() => setShowRecycleModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-[#CBD5E1] disabled:text-[#6B7280] rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap tabular-nums"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Move Selected ({summary.selectedFiles}) · {formatBytes(summary.reclaimableBytes)}
              </button>
            </div>
          </div>

          {/* Scan Progress Bar (only visible during active scan) */}
          {isScanning && (
            <div className="h-1 bg-[#E2E6EC] w-full overflow-hidden">
              <div
                className="h-full bg-[#0F6CBD] transition-all duration-300"
                style={{ width: `${scanState.percent}%` }}
              />
            </div>
          )}

          {/* 3-Pane Desktop Simulator Layout */}
          <div className="flex-1 min-h-0 p-4 flex gap-4 overflow-hidden">
            <SidebarControls
              folders={folders}
              extraPresetsAvailable={extraIndex < EXTRA_FOLDER_PRESETS.length}
              onToggleFolder={handleToggleFolder}
              onAddPresetFolder={handleAddPresetFolder}
              config={config}
              onOpenSettings={() => setShowSettingsModal(true)}
              onResetSimulator={handleResetSimulator}
            />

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
    </div>
  );
}
