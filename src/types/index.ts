export type ThemeMode = "dark" | "light" | "system";
export type UiStyle = "minimal" | "rounded" | "sharp";
export type DensityMode = "compact" | "comfortable" | "spacious";
export type SurfaceStyle = "solid" | "glass";
export type FontFamily = "inter" | "geometric" | "serif" | "mono";
export type MotionPreference = "normal" | "reduced" | "off";
export type LayoutMode = "sidebar" | "topbar" | "cards" | "compact" | "focus";
export type SidebarStyle = "standard" | "compact" | "translucent";
export type BackgroundStyle = "solid" | "gradient" | "wallpaper";
export type StartPage = "overview" | "tabs" | "collections";
export type StartupBehavior = "restore-last" | "open-defaults" | "do-nothing";

export type WidgetId =
  | "clock"
  | "stats"
  | "favorites"
  | "activity"
  | "recent-tabs"
  | "focus-goal"
  | "search"
  | "pinned-resources";

export type WidgetSize = "sm" | "md" | "lg";

export interface DashboardWidgetConfig {
  id: WidgetId;
  label: string;
  enabled: boolean;
  order: number;
  size: WidgetSize;
}

export interface AppearanceSettings {
  themeMode: ThemeMode;
  accentColor: string;
  backgroundStyle: BackgroundStyle;
  gradientPreset: string;
  wallpaperDataUrl?: string;
  wallpaperDim: number; // 0 to 0.85
  wallpaperBlur: number; // 0 to 20 (px)
  fontFamily: FontFamily;
  uiStyle: UiStyle;
  density: DensityMode;
  surfaceStyle: SurfaceStyle;
  sidebarStyle: SidebarStyle;
  motion: MotionPreference;
  layout: LayoutMode;
  textScale?: number; // 0.85 to 1.3
  dockWidth?: number; // 180 to 340 (px)
  shadow?: number; // 0 to 1
  contrast?: "normal" | "high";
}

export type WidgetKind =
  | "clock" | "goal" | "focus" | "calendar" | "tasks" | "notes" | "starred" | "recent" | "reading"
  | "history" | "activity" | "stats" | "text" | "checklist" | "site" | "weather" | "feed";

export interface BoardWidget {
  id: string;
  kind: WidgetKind;
  size: "sm" | "md" | "lg";
  text?: string;
  done?: string[];
}

export type WorkspaceAppearance = Partial<AppearanceSettings>;

export interface WorkspaceBehavior {
  defaultLayout: LayoutMode | "inherit";
  startPage: StartPage;
  autoSaveMinutes: number; // 0 disables auto-save
  inactiveTabDays: number;
  notificationsEnabled: boolean;
  startupBehavior: StartupBehavior;
  defaultUrls: string[];
}

export interface Workspace {
  id: string;
  name: string;
  description?: string;
  color: string;
  icon: string;
  coverImage?: string;
  parentId: string | null;
  order: number;
  isFavorite: boolean;
  isPinned: boolean;
  isArchived: boolean;
  isPrivate: boolean;
  templateId?: string;
  appearance?: WorkspaceAppearance;
  behavior: WorkspaceBehavior;
  board?: BoardWidget[];
  smart?: SmartFolder[];
  goal?: { text: string; done: boolean; day: string };
  /** A temporary space is archived, never deleted, at this time. */
  expiresAt?: number;
  lock?: { salt: string; hash: string };
  createdAt: number;
  updatedAt: number;
  lastAccessedAt: number;
}

export interface TabCollection {
  id: string;
  workspaceId: string;
  parentId: string | null;
  name: string;
  description?: string;
  color?: string;
  order: number;
  isStarred: boolean;
  createdAt: number;
  updatedAt: number;
}

/** A folder that shows every link matching all its conditions. It holds nothing itself. */
export interface SmartFolder {
  id: string;
  name: string;
  words?: string;
  site?: string;
  tag?: string;
  show: "any" | "unopened" | "idle" | "starred" | "later" | "noted";
}

export type SavedTabStatus = "active" | "inactive" | "broken";

export interface SavedTab {
  id: string;
  workspaceId: string;
  collectionId?: string | null;
  title: string;
  customLabel?: string;
  url: string;
  domain: string;
  favicon?: string;
  position: number;
  tags: string[];
  notes?: string;
  isFavorite: boolean;
  isPinned: boolean;
  status: SavedTabStatus;
  lastOpenedAt?: number;
  /** When it was set aside to read later. Empty once read. */
  queuedAt?: number;
  /** Minutes the page takes to read, once worked out. */
  minutes?: number;
  /** Percent read, as the person marked it. */
  progress?: number;
  createdAt: number;
  updatedAt: number;
}

export type SessionTrigger = "manual" | "auto" | "pre-restore";

export interface SessionTabEntry {
  id: string;
  title: string;
  url: string;
  domain: string;
  favicon?: string;
  position: number;
  pinned: boolean;
  windowIndex: number;
}

export interface SavedSession {
  id: string;
  workspaceId: string;
  name?: string;
  notes?: string;
  trigger: SessionTrigger;
  tabs: SessionTabEntry[];
  windowCount: number;
  pinnedCount: number;
  isStarred?: boolean;
  savedAt: number;
}

export type TemplateCategory =
  | "development"
  | "study"
  | "research"
  | "career"
  | "content"
  | "business"
  | "personal"
  | "custom";

export interface TemplateStarterLink {
  title: string;
  url: string;
  collectionName?: string;
  tags?: string[];
}

export interface WorkspaceTemplate {
  id: string;
  name: string;
  description: string;
  category: TemplateCategory;
  icon: string;
  color: string;
  isBuiltIn: boolean;
  defaultCollections: string[];
  starterLinks: TemplateStarterLink[];
  starterTasks?: string[];
  appearance?: WorkspaceAppearance;
  behavior?: Partial<WorkspaceBehavior>;
  createdAt: number;
  updatedAt: number;
}

export interface CustomizationProfile {
  id: string;
  name: string;
  description: string;
  isBuiltIn: boolean;
  settings: AppearanceSettings;
  createdAt: number;
  updatedAt: number;
}

export interface AppPreferences extends AppearanceSettings {
  id: "global";
  activeProfileId: string | null;
  widgets: DashboardWidgetConfig[];
  focusGoal: string;
  showArchiveInSidebar: boolean;
  updatedAt: number;
}

export type WorkspaceActivityType =
  | "created"
  | "renamed"
  | "updated"
  | "duplicated"
  | "archived"
  | "unarchived"
  | "reordered"
  | "customized"
  | "tabs-saved"
  | "session-restored"
  | "collection-created"
  | "template-applied";

export interface WorkspaceActivity {
  id: string;
  workspaceId: string;
  type: WorkspaceActivityType;
  summary: string;
  timestamp: number;
}

export interface DuplicateGroup {
  normalizedUrl: string;
  domain: string;
  count: number;
  tabIds: string[];
}

export interface Task {
  id: string;
  workspaceId: string;
  title: string;
  /** Calendar day as YYYY-MM-DD, or null. */
  due: string | null;
  important: boolean;
  url?: string;
  /** Set once work has begun; the board shows it under Doing. */
  startedAt?: number | null;
  repeat?: "daily" | "weekly" | "monthly" | null;
  steps?: Array<{ text: string; done: boolean }>;
  doneAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface Note {
  id: string;
  workspaceId: string;
  body: string;
  isPinned?: boolean;
  createdAt: number;
  updatedAt: number;
}

/** A tab put away for now. It isn't on the shelf and leaves when reopened. */
export interface ParkedTab {
  id: string;
  workspaceId: string;
  title: string;
  url: string;
  favicon?: string;
  parkedAt: number;
  wakeAt: number | null;
}

/** A tab closed lately, by hand or by the browser. */
export interface ClosedTab { id: string; workspaceId: string; title: string; url: string; favicon?: string; closedAt: number }

export type UsageKind = "open" | "focus";
export interface UsageRow { id: string; day: string; workspaceId: string; kind: UsageKind; seconds: number }

export type AutomationTrigger = "page-opened" | "page-kept" | "space-entered";
export type AutomationAction = "tag" | "keep" | "read-later" | "add-task" | "open-links" | "remind";
export interface Automation {
  id: string;
  name: string;
  enabled: boolean;
  trigger: AutomationTrigger;
  /** For page triggers: every filled-in condition must match. */
  site?: string;
  titleHas?: string;
  /** The space it applies to, or null for any. */
  inSpace: string | null;
  action: AutomationAction;
  /** Where kept pages and tasks go, or null for the space the page is in. */
  toSpace: string | null;
  text?: string;
  createdAt: number;
}
export interface AutomationRun { id: string; automationId: string; name: string; summary: string; failed: boolean; at: number }

/** A site that belongs to a space. */
export interface SiteRule {
  id: string;
  site: string;
  workspaceId: string;
  collectionId: string | null;
  /** Also bring its open tabs to the space's window. */
  move: boolean;
  createdAt: number;
}

export interface TabSpaceBackupEnvelope {
  format: "tabspace-backup";
  schemaVersion: 5;
  exportedAt: number;
  workspaces: Workspace[];
  collections: TabCollection[];
  tabs: SavedTab[];
  sessions: SavedSession[];
  tasks: Task[];
  notes: Note[];
  rules: SiteRule[];
  parked: ParkedTab[];
  usage: UsageRow[];
  automations: Automation[];
  templates: WorkspaceTemplate[];
  customizationProfiles: CustomizationProfile[];
  preferences: AppPreferences | null;
  activity: WorkspaceActivity[];
}

export interface EffectiveAppearance extends AppearanceSettings {
  resolvedTheme: "dark" | "light";
  accentSoft: string;
  accentBorder: string;
  hasWorkspaceOverride: boolean;
}

// Legacy v0.1.0 shapes preserved strictly for Dexie v1 -> v2 migration
export interface LegacyWorkspaceV1 {
  id: string;
  name: string;
  description?: string;
  color: string;
  icon: string;
  createdAt: number;
  updatedAt: number;
}

export interface LegacySavedTabV1 {
  id: string;
  workspaceId: string;
  title: string;
  url: string;
  favicon?: string;
  position: number;
  createdAt: number;
}

export interface LegacySavedSessionV1 {
  id: string;
  workspaceId: string;
  tabs: LegacySavedTabV1[];
  savedAt: number;
}
