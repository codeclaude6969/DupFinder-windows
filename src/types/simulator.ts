export type MatchKind = 'exact' | 'similar';

export type RecycleSupport = 'supported' | 'network_permanent' | 'oversized';

export type AutoSelectRule =
  | 'keep_highest_resolution'
  | 'keep_oldest'
  | 'keep_newest'
  | 'keep_largest_file'
  | 'clear_all';

export type WorkspaceView = 'simulator' | 'slint' | 'rust';

export type WizardStage = 'welcome' | 'folders' | 'scanning' | 'results';

export type ScanMode = 'duplicates' | 'similar';

export type ResultsViewMode = 'grid' | 'details' | 'compare';

export type GroupFilterTab = 'all' | 'exact' | 'similar' | 'warnings';

export type SortOption = 'reclaimable' | 'similarity' | 'count';

export interface ScanFolder {
  id: string;
  path: string;
  label: string;
  enabled: boolean;
  isCloudSynced?: boolean;
  isFile?: boolean;
  estimatedImages: number;
}

export interface ScanConfig {
  detectExact: boolean;
  detectSimilar: boolean;
  similarityThreshold: number; // 1..100
  useOfflineAi?: boolean;
  skipCloudPlaceholders: boolean;
  skipReparsePoints: boolean;
  dedupeHardLinks: boolean;
  excludeSystemPaths: boolean;
}

export interface ImageMember {
  id: string;
  fileName: string;
  directory: string;
  fullPath: string;
  imageUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  modifiedIso: string;
  modifiedEpoch: number;
  format: string;
  blake3Prefix: string;
  dhashHex: string;
  similarityPct: number;
  hammingDistance: number;
  isHardLinkSibling: boolean;
  hardLinkIdentity?: string;
  recycleSupport: RecycleSupport;
  selectedForRemoval: boolean;
}

export interface DuplicateGroup {
  id: string;
  title: string;
  kind: MatchKind;
  similarityPct: number;
  members: ImageMember[];
}

export interface RecycledRecord {
  id: string;
  groupId: string;
  member: ImageMember;
  recycledAt: string;
}

export interface ScanProgressState {
  phase: 'idle' | 'walking' | 'hashing' | 'grouping' | 'complete' | 'cancelled';
  label: string;
  currentFolder: string;
  percent: number;
  elapsedSecs: number;
  scannedCount: number;
  foundBytes: number;
  skippedCloud: number;
  skippedReparse: number;
}
