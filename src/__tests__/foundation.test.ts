import { describe, expect, it } from "vitest";
import {
  DEFAULT_PREFERENCES,
  extractDomain,
  hexToRgb,
  isValidHexColor,
  normalizeUrl,
  upgradeV1Session,
  upgradeV1Tab,
  upgradeV1Workspace,
} from "../database/defaults";
import {
  buildAppearanceCssVars,
  MAX_WALLPAPER_BYTES,
  resolveEffectiveAppearance,
  resolveEffectiveLayout,
  validateWallpaperFile,
} from "../services/customization";
import { findDuplicateTabs, sortWorkspaces } from "../services/workspaces";
import type { SavedTab, Workspace } from "../types";

describe("URL & colour helpers", () => {
  it("extracts clean domains without www prefix", () => {
    expect(extractDomain("https://www.github.com/openai")).toBe("github.com");
    expect(extractDomain("http://localhost:5173/dashboard")).toBe("localhost");
    expect(extractDomain("not-a-url")).toBe("not-a-url");
  });

  it("normalizes URLs for duplicate detection", () => {
    expect(normalizeUrl("https://www.Example.com/docs/#intro")).toBe(
      normalizeUrl("https://example.com/docs"),
    );
  });

  it("validates and parses hex colours safely", () => {
    expect(isValidHexColor("#8b9cf6")).toBe(true);
    expect(isValidHexColor("#fff")).toBe(false);
    expect(hexToRgb("#00ff80")).toEqual({ r: 0, g: 255, b: 128 });
  });
});

describe("Dexie v1 -> v2 upgrade helpers", () => {
  it("upgrades v1 workspace preserving identity and adding defaults", () => {
    const upgraded = upgradeV1Workspace(
      {
        id: "ws-1",
        name: "College",
        description: "CS semester",
        color: "#65BFA8",
        icon: "book-open",
        createdAt: 1000,
        updatedAt: 2000,
      },
      2,
    );
    expect(upgraded.id).toBe("ws-1");
    expect(upgraded.name).toBe("College");
    expect(upgraded.order).toBe(2);
    expect(upgraded.parentId).toBeNull();
    expect(upgraded.isArchived).toBe(false);
    expect(upgraded.behavior.autoSaveMinutes).toBe(2);
    expect(upgraded.lastAccessedAt).toBe(2000);
  });

  it("upgrades v1 saved tab preserving metadata and adding domain & tags", () => {
    const upgraded = upgradeV1Tab({
      id: "tab-1",
      workspaceId: "ws-1",
      title: "MDN",
      url: "https://www.developer.mozilla.org/en-US/",
      position: 3,
      createdAt: 1500,
    });
    expect(upgraded.domain).toBe("developer.mozilla.org");
    expect(upgraded.tags).toEqual([]);
    expect(upgraded.status).toBe("active");
    expect(upgraded.position).toBe(3);
  });

  it("upgrades v1 session preserving embedded tabs as SessionTabEntry[]", () => {
    const upgraded = upgradeV1Session({
      id: "sess-1",
      workspaceId: "ws-1",
      savedAt: 3000,
      tabs: [
        {
          id: "t-1",
          workspaceId: "ws-1",
          title: "GitHub",
          url: "https://github.com",
          position: 0,
          createdAt: 3000,
        },
      ],
    });
    expect(upgraded.trigger).toBe("manual");
    expect(upgraded.windowCount).toBe(1);
    expect(upgraded.tabs[0].domain).toBe("github.com");
    expect(upgraded.tabs[0].pinned).toBe(false);
  });
});

describe("Customization Engine", () => {
  const baseWorkspace: Workspace = upgradeV1Workspace(
    {
      id: "ws-custom",
      name: "Design",
      color: "#8b9cf6",
      icon: "sparkles",
      createdAt: 1,
      updatedAt: 1,
    },
    0,
  );

  it("resolves system theme mode from prefers-color-scheme", () => {
    const prefs = { ...DEFAULT_PREFERENCES, themeMode: "system" as const };
    expect(resolveEffectiveAppearance(prefs, null, true).resolvedTheme).toBe("dark");
    expect(resolveEffectiveAppearance(prefs, null, false).resolvedTheme).toBe("light");
  });

  it("applies workspace appearance overrides over global defaults", () => {
    const ws: Workspace = {
      ...baseWorkspace,
      appearance: {
        themeMode: "light",
        accentColor: "#e87ea1",
        density: "compact",
      },
      behavior: { ...baseWorkspace.behavior, defaultLayout: "topbar" },
    };
    const effective = resolveEffectiveAppearance(DEFAULT_PREFERENCES, ws, true);
    expect(effective.resolvedTheme).toBe("light");
    expect(effective.accentColor).toBe("#e87ea1");
    expect(effective.density).toBe("compact");
    expect(effective.layout).toBe("topbar");
    expect(effective.hasWorkspaceOverride).toBe(true);
    expect(resolveEffectiveLayout(DEFAULT_PREFERENCES, ws)).toBe("topbar");
  });

  it("builds CSS variables with clamped wallpaper settings and readable ink", () => {
    const effective = resolveEffectiveAppearance(
      { ...DEFAULT_PREFERENCES, accentColor: "#f8fafc", wallpaperDim: 2, wallpaperBlur: 99 },
      null,
      true,
    );
    const vars = buildAppearanceCssVars(effective);
    expect(vars["--accent-ink"]).toBe("#0e1118");
    expect(vars["--wallpaper-dim"]).toBe("0.85");
    expect(vars["--wallpaper-blur"]).toBe("20px");
  });

  it("validates wallpaper MIME type and file size", () => {
    expect(validateWallpaperFile({ type: "image/png", size: 1024 })).toBeNull();
    expect(validateWallpaperFile({ type: "image/svg+xml", size: 1024 })).toMatch(/PNG, JPG/);
    expect(validateWallpaperFile({ type: "image/jpeg", size: MAX_WALLPAPER_BYTES + 1 })).toMatch(/2 MB/);
  });
});

describe("Workspace Engine pure helpers", () => {
  it("detects duplicate saved tabs regardless of www, trailing slash, or hash", () => {
    const makeTab = (id: string, url: string): SavedTab => ({
      id,
      workspaceId: "w1",
      title: id,
      url,
      domain: extractDomain(url),
      position: 0,
      tags: [],
      isFavorite: false,
      isPinned: false,
      status: "active",
      createdAt: 1,
      updatedAt: 1,
    });
    const groups = findDuplicateTabs([
      makeTab("a", "https://www.github.com/docs/"),
      makeTab("b", "https://github.com/docs#top"),
      makeTab("c", "https://example.com"),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].count).toBe(2);
    expect(groups[0].tabIds).toEqual(["a", "b"]);
  });

  it("sorts pinned workspaces first, archived last, respecting manual order", () => {
    const ws = (id: string, order: number, isPinned = false, isArchived = false): Workspace => ({
      ...upgradeV1Workspace(
        { id, name: id, color: "#8b9cf6", icon: "folder", createdAt: 1, updatedAt: 1 },
        order,
      ),
      isPinned,
      isArchived,
    });
    const sorted = sortWorkspaces([
      ws("normal-2", 2),
      ws("archived", 0, false, true),
      ws("pinned", 5, true),
      ws("normal-1", 1),
    ]);
    expect(sorted.map((item) => item.id)).toEqual(["pinned", "normal-1", "normal-2", "archived"]);
  });
});
