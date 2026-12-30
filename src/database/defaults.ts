import type {
  AppearanceSettings,
  AppPreferences,
  CustomizationProfile,
  DashboardWidgetConfig,
  LegacySavedSessionV1,
  LegacySavedTabV1,
  LegacyWorkspaceV1,
  SavedSession,
  SavedTab,
  Workspace,
  WorkspaceBehavior,
  WorkspaceTemplate,
} from "../types";

export const ACCENT_PRESETS = [
  { id: "indigo", label: "Indigo", value: "#8b9cf6" },
  { id: "iris", label: "Iris", value: "#a78bfa" },
  { id: "mint", label: "Mint", value: "#5fc497" },
  { id: "sky", label: "Sky", value: "#58b4e8" },
  { id: "amber", label: "Amber", value: "#e5a65e" },
  { id: "rose", label: "Rose", value: "#e87ea1" },
  { id: "graphite", label: "Slate", value: "#94a3b8" },
] as const;

export const GRADIENT_PRESETS = [
  {
    id: "aurora",
    label: "Aurora Mist",
    dark: "radial-gradient(ellipse at 78% -12%, rgba(139, 156, 246, 0.16) 0%, transparent 46%), radial-gradient(ellipse at 14% 92%, rgba(95, 196, 151, 0.08) 0%, transparent 44%)",
    light: "radial-gradient(ellipse at 78% -12%, rgba(99, 102, 241, 0.12) 0%, transparent 48%), radial-gradient(ellipse at 14% 92%, rgba(16, 185, 129, 0.08) 0%, transparent 44%)",
  },
  {
    id: "dusk",
    label: "Violet Dusk",
    dark: "radial-gradient(ellipse at 72% -10%, rgba(167, 139, 250, 0.18) 0%, transparent 48%), radial-gradient(ellipse at 8% 35%, rgba(232, 126, 161, 0.08) 0%, transparent 42%)",
    light: "radial-gradient(ellipse at 72% -10%, rgba(139, 92, 246, 0.12) 0%, transparent 48%), radial-gradient(ellipse at 8% 35%, rgba(236, 72, 153, 0.07) 0%, transparent 42%)",
  },
  {
    id: "ocean",
    label: "Nordic Sea",
    dark: "radial-gradient(ellipse at 80% -15%, rgba(88, 180, 232, 0.16) 0%, transparent 46%), radial-gradient(ellipse at 18% 85%, rgba(95, 196, 151, 0.09) 0%, transparent 45%)",
    light: "radial-gradient(ellipse at 80% -15%, rgba(14, 165, 233, 0.12) 0%, transparent 46%), radial-gradient(ellipse at 18% 85%, rgba(16, 185, 129, 0.08) 0%, transparent 45%)",
  },
  {
    id: "ember",
    label: "Warm Paper",
    dark: "radial-gradient(ellipse at 76% -12%, rgba(229, 166, 94, 0.14) 0%, transparent 46%), radial-gradient(ellipse at 15% 88%, rgba(232, 126, 161, 0.07) 0%, transparent 44%)",
    light: "radial-gradient(ellipse at 76% -12%, rgba(217, 119, 6, 0.10) 0%, transparent 46%), radial-gradient(ellipse at 15% 88%, rgba(244, 114, 182, 0.06) 0%, transparent 44%)",
  },
  {
    id: "none",
    label: "Calm None",
    dark: "none",
    light: "none",
  },
] as const;

export const ICON_OPTIONS = [
  "code",
  "book-open",
  "coffee",
  "folder",
  "briefcase",
  "graduation-cap",
  "compass",
  "layers",
  "rocket",
  "sparkles",
  "globe",
  "pen-tool",
  "terminal",
  "flask-conical",
  "plane",
  "shield",
] as const;

export const DEFAULT_WORKSPACE_BEHAVIOR: WorkspaceBehavior = {
  defaultLayout: "inherit",
  startPage: "overview",
  autoSaveMinutes: 2,
  inactiveTabDays: 7,
  notificationsEnabled: false,
  startupBehavior: "restore-last",
  defaultUrls: [],
};

export const DEFAULT_DASHBOARD_WIDGETS: DashboardWidgetConfig[] = [
  { id: "stats", label: "Workspace stats", enabled: true, order: 0, size: "lg" },
  { id: "clock", label: "Clock & date", enabled: true, order: 1, size: "sm" },
  { id: "focus-goal", label: "Daily focus goal", enabled: true, order: 2, size: "md" },
  { id: "favorites", label: "Pinned & favourites", enabled: true, order: 3, size: "md" },
  { id: "activity", label: "Workspace activity", enabled: true, order: 4, size: "md" },
  { id: "recent-tabs", label: "Recent saved tabs", enabled: false, order: 5, size: "md" },
  { id: "pinned-resources", label: "Pinned resources", enabled: false, order: 6, size: "md" },
  { id: "search", label: "Quick search bar", enabled: false, order: 7, size: "lg" },
];

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  themeMode: "dark",
  accentColor: "#8b9cf6",
  backgroundStyle: "gradient",
  gradientPreset: "aurora",
  wallpaperDim: 0.45,
  wallpaperBlur: 4,
  fontFamily: "inter",
  uiStyle: "minimal",
  density: "comfortable",
  surfaceStyle: "glass",
  sidebarStyle: "translucent",
  motion: "normal",
  layout: "sidebar",
};

const SEED_TIME = 1735689600000;

export const BUILT_IN_PROFILES: CustomizationProfile[] = [
  {
    id: "profile-midnight",
    name: "Midnight",
    description: "Dark, minimal, indigo glow with translucent glass surfaces.",
    isBuiltIn: true,
    settings: { ...DEFAULT_APPEARANCE },
    createdAt: SEED_TIME,
    updatedAt: SEED_TIME,
  },
  {
    id: "profile-focus",
    name: "Focus",
    description: "Distraction-free compact surfaces with reduced motion.",
    isBuiltIn: true,
    settings: {
      themeMode: "dark",
      accentColor: "#94a3b8",
      backgroundStyle: "solid",
      gradientPreset: "none",
      wallpaperDim: 0.65,
      wallpaperBlur: 8,
      fontFamily: "mono",
      uiStyle: "sharp",
      density: "compact",
      surfaceStyle: "solid",
      sidebarStyle: "compact",
      motion: "reduced",
      layout: "compact",
    },
    createdAt: SEED_TIME,
    updatedAt: SEED_TIME,
  },
  {
    id: "profile-studio",
    name: "Studio",
    description: "Spacious, rounded workspace with expressive violet dusk gradient.",
    isBuiltIn: true,
    settings: {
      themeMode: "dark",
      accentColor: "#a78bfa",
      backgroundStyle: "gradient",
      gradientPreset: "dusk",
      wallpaperDim: 0.4,
      wallpaperBlur: 4,
      fontFamily: "geometric",
      uiStyle: "rounded",
      density: "spacious",
      surfaceStyle: "glass",
      sidebarStyle: "standard",
      motion: "normal",
      layout: "cards",
    },
    createdAt: SEED_TIME,
    updatedAt: SEED_TIME,
  },
  {
    id: "profile-professional",
    name: "Professional",
    description: "Clean, high-contrast light theme built for daytime clarity.",
    isBuiltIn: true,
    settings: {
      themeMode: "light",
      accentColor: "#5b6be1",
      backgroundStyle: "solid",
      gradientPreset: "none",
      wallpaperDim: 0.25,
      wallpaperBlur: 0,
      fontFamily: "inter",
      uiStyle: "minimal",
      density: "comfortable",
      surfaceStyle: "solid",
      sidebarStyle: "standard",
      motion: "normal",
      layout: "sidebar",
    },
    createdAt: SEED_TIME,
    updatedAt: SEED_TIME,
  },
  {
    id: "profile-paper",
    name: "Paper",
    description: "Light, serif and quiet, like a printed page.",
    isBuiltIn: true,
    settings: { ...DEFAULT_APPEARANCE, themeMode: "light", backgroundStyle: "solid", fontFamily: "serif", uiStyle: "sharp", density: "spacious" },
    createdAt: SEED_TIME,
    updatedAt: SEED_TIME,
  },
  {
    id: "profile-contrast",
    name: "High contrast",
    description: "The strongest text and edges, with no motion.",
    isBuiltIn: true,
    settings: { ...DEFAULT_APPEARANCE, backgroundStyle: "solid", surfaceStyle: "solid", motion: "off", contrast: "high", textScale: 1.1 },
    createdAt: SEED_TIME,
    updatedAt: SEED_TIME,
  },
];

export const DEFAULT_PREFERENCES: AppPreferences = {
  id: "global",
  activeProfileId: "profile-midnight",
  ...DEFAULT_APPEARANCE,
  widgets: DEFAULT_DASHBOARD_WIDGETS.map((widget) => ({ ...widget })),
  focusGoal: "Finish Milestone 1 foundations cleanly.",
  showArchiveInSidebar: false,
  updatedAt: SEED_TIME,
};

export const DEFAULT_WORKSPACES_SEED: Array<
  Pick<Workspace, "name" | "description" | "color" | "icon" | "isPinned" | "isFavorite">
> = [
  {
    name: "Development",
    description: "Code, docs, repositories and tooling",
    color: "#8b9cf6",
    icon: "code",
    isPinned: true,
    isFavorite: true,
  },
  {
    name: "Research",
    description: "Papers, articles and deep reading",
    color: "#5fc497",
    icon: "book-open",
    isPinned: false,
    isFavorite: true,
  },
  {
    name: "Personal",
    description: "Everything outside work and study",
    color: "#e5a65e",
    icon: "coffee",
    isPinned: false,
    isFavorite: false,
  },
];

export const BUILT_IN_TEMPLATES: WorkspaceTemplate[] = [
  {
    id: "tpl-software-dev",
    name: "Software Development",
    description: "Repositories, docs, debugging references and deployment links.",
    category: "development",
    icon: "code",
    color: "#8b9cf6",
    isBuiltIn: true,
    defaultCollections: ["Repositories", "Documentation", "Testing & Deploy"],
    starterLinks: [
      { title: "GitHub", url: "https://github.com", collectionName: "Repositories", tags: ["git"] },
      { title: "MDN Web Docs", url: "https://developer.mozilla.org", collectionName: "Documentation", tags: ["docs"] },
      { title: "TypeScript Handbook", url: "https://www.typescriptlang.org/docs/", collectionName: "Documentation", tags: ["ts"] },
    ],
    starterTasks: ["Add your main repository", "Write down how to run the project"],
    appearance: { accentColor: "#8b9cf6", gradientPreset: "aurora" },
    behavior: { startPage: "tabs", autoSaveMinutes: 2 },
    createdAt: SEED_TIME,
    updatedAt: SEED_TIME,
  },
  {
    id: "tpl-university",
    name: "University Semester",
    description: "Courses, assignments, lecture notes and research papers.",
    category: "study",
    icon: "graduation-cap",
    color: "#58b4e8",
    isBuiltIn: true,
    defaultCollections: ["Courses", "Assignments", "Reading List"],
    starterLinks: [
      { title: "Google Scholar", url: "https://scholar.google.com", collectionName: "Reading List", tags: ["papers"] },
    ],
    starterTasks: ["Add each course page", "Put assignment dates in Tasks"],
    appearance: { accentColor: "#58b4e8", gradientPreset: "ocean" },
    behavior: { startPage: "overview", autoSaveMinutes: 5 },
    createdAt: SEED_TIME,
    updatedAt: SEED_TIME,
  },
  {
    id: "tpl-research",
    name: "Research Project",
    description: "Primary sources, reading queue and citation references.",
    category: "research",
    icon: "flask-conical",
    color: "#5fc497",
    isBuiltIn: true,
    defaultCollections: ["Reading Queue", "Primary Sources", "References"],
    starterLinks: [
      { title: "arXiv", url: "https://arxiv.org", collectionName: "Primary Sources", tags: ["research"] },
      { title: "Semantic Scholar", url: "https://www.semanticscholar.org", collectionName: "References", tags: ["citations"] },
    ],
    starterTasks: ["Write the research question in a note", "Collect five primary sources"],
    appearance: { accentColor: "#5fc497", gradientPreset: "ocean" },
    behavior: { startPage: "collections", autoSaveMinutes: 3 },
    createdAt: SEED_TIME,
    updatedAt: SEED_TIME,
  },
  {
    id: "tpl-job-apps",
    name: "Job Applications",
    description: "Boards, target companies, portfolio links and interview prep.",
    category: "career",
    icon: "briefcase",
    color: "#a78bfa",
    isBuiltIn: true,
    defaultCollections: ["Job Boards", "Target Companies", "Interview Prep"],
    starterLinks: [
      { title: "LinkedIn Jobs", url: "https://www.linkedin.com/jobs/", collectionName: "Job Boards", tags: ["jobs"] },
    ],
    starterTasks: ["Update your CV", "List ten companies"],
    appearance: { accentColor: "#a78bfa", gradientPreset: "dusk" },
    behavior: { startPage: "overview", autoSaveMinutes: 5 },
    createdAt: SEED_TIME,
    updatedAt: SEED_TIME,
  },
  {
    id: "tpl-content",
    name: "Content Creation",
    description: "Inspiration boards, publishing tools and performance tracking.",
    category: "content",
    icon: "pen-tool",
    color: "#e87ea1",
    isBuiltIn: true,
    defaultCollections: ["Inspiration", "Publishing", "Analytics"],
    starterLinks: [],
    starterTasks: ["Collect three ideas", "Plan the next piece"],
    appearance: { accentColor: "#e87ea1", gradientPreset: "dusk" },
    behavior: { startPage: "overview", autoSaveMinutes: 5 },
    createdAt: SEED_TIME,
    updatedAt: SEED_TIME,
  },
  {
    id: "tpl-business",
    name: "Business Operations",
    description: "Sales, customer research, finance and day-to-day operations.",
    category: "business",
    icon: "layers",
    color: "#e5a65e",
    isBuiltIn: true,
    defaultCollections: ["Sales & CRM", "Finance", "Operations"],
    starterLinks: [],
    starterTasks: ["Add the tools you open every day", "List this week's priorities"],
    appearance: { accentColor: "#e5a65e", gradientPreset: "ember" },
    behavior: { startPage: "overview", autoSaveMinutes: 2 },
    createdAt: SEED_TIME,
    updatedAt: SEED_TIME,
  },
  {
    id: "tpl-travel",
    name: "Travel Planning",
    description: "Flights, stays, itineraries, maps and local recommendations.",
    category: "personal",
    icon: "plane",
    color: "#5fc497",
    isBuiltIn: true,
    defaultCollections: ["Flights & Stays", "Itinerary", "Maps & Guides"],
    starterLinks: [],
    starterTasks: ["Compare flights", "Check passport and visa dates"],
    appearance: { accentColor: "#5fc497", gradientPreset: "aurora" },
    behavior: { startPage: "collections", autoSaveMinutes: 10 },
    createdAt: SEED_TIME,
    updatedAt: SEED_TIME,
  },
  {
    id: "tpl-freelance",
    name: "Freelance Client",
    description: "Briefs, deliverables, invoices and feedback for one client.",
    category: "business",
    icon: "rocket",
    color: "#e87ea1",
    isBuiltIn: true,
    defaultCollections: ["Brief", "Deliverables", "Invoices"],
    starterLinks: [],
    starterTasks: ["Save the brief", "Agree the first deadline"],
    behavior: { autoSaveMinutes: 5 },
    createdAt: SEED_TIME,
    updatedAt: SEED_TIME,
  },
];

export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return url;
  }
}

export function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    const pathname = parsed.pathname.replace(/\/+$/, "") || "/";
    return `${parsed.protocol}//${parsed.hostname.replace(/^www\./i, "").toLowerCase()}${parsed.port ? `:${parsed.port}` : ""}${pathname}${parsed.search}`;
  } catch {
    return url.trim().toLowerCase();
  }
}

/**
 * Identity used when deciding whether a link is already kept. Unlike
 * normalizeUrl it respects the hash, because many apps route with it.
 */
export function savedUrlKey(url: string): string {
  try {
    return normalizeUrl(url) + new URL(url).hash;
  } catch {
    return normalizeUrl(url);
  }
}

export function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = isValidHexColor(hex) ? hex.trim().slice(1) : "8b9cf6";
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function cloneBehavior(behavior?: Partial<WorkspaceBehavior>): WorkspaceBehavior {
  return {
    ...DEFAULT_WORKSPACE_BEHAVIOR,
    ...behavior,
    defaultUrls: [...(behavior?.defaultUrls ?? DEFAULT_WORKSPACE_BEHAVIOR.defaultUrls)],
  };
}

export function upgradeV1Workspace(legacy: LegacyWorkspaceV1, order: number): Workspace {
  return {
    id: legacy.id,
    name: legacy.name,
    description: legacy.description,
    color: legacy.color || "#8b9cf6",
    icon: legacy.icon || "folder",
    parentId: null,
    order,
    isFavorite: false,
    isPinned: false,
    isArchived: false,
    isPrivate: false,
    behavior: cloneBehavior(),
    createdAt: legacy.createdAt,
    updatedAt: legacy.updatedAt,
    lastAccessedAt: legacy.updatedAt,
  };
}

export function upgradeV1Tab(legacy: LegacySavedTabV1): SavedTab {
  return {
    id: legacy.id,
    workspaceId: legacy.workspaceId,
    collectionId: null,
    title: legacy.title,
    url: legacy.url,
    domain: extractDomain(legacy.url),
    favicon: legacy.favicon,
    position: legacy.position,
    tags: [],
    isFavorite: false,
    isPinned: false,
    status: "active",
    createdAt: legacy.createdAt,
    updatedAt: legacy.createdAt,
  };
}

export function upgradeV1Session(legacy: LegacySavedSessionV1): SavedSession {
  const entries = (legacy.tabs ?? []).map((tab, index) => ({
    id: tab.id,
    title: tab.title,
    url: tab.url,
    domain: extractDomain(tab.url),
    favicon: tab.favicon,
    position: typeof tab.position === "number" ? tab.position : index,
    pinned: false,
    windowIndex: 0,
  }));

  return {
    id: legacy.id,
    workspaceId: legacy.workspaceId,
    trigger: "manual",
    tabs: entries,
    windowCount: 1,
    pinnedCount: 0,
    savedAt: legacy.savedAt,
  };
}
