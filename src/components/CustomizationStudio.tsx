import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ImagePlus,
  LayoutGrid,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import { ACCENT_PRESETS, GRADIENT_PRESETS } from "../database/defaults";
import { readFileAsDataUrl } from "../services/customization";
import type {
  AppPreferences,
  CustomizationProfile,
  DashboardWidgetConfig,
  DensityMode,
  FontFamily,
  LayoutMode,
  MotionPreference,
  SidebarStyle,
  StartPage,
  StartupBehavior,
  SurfaceStyle,
  ThemeMode,
  UiStyle,
  WidgetSize,
  Workspace,
  WorkspaceAppearance,
  WorkspaceBehavior,
} from "../types";

type StudioTab = "appearance" | "layouts" | "widgets" | "profiles" | "behavior";
type StudioScope = "global" | "workspace";

interface CustomizationStudioProps {
  preferences: AppPreferences;
  profiles: CustomizationProfile[];
  workspace: Workspace | null;
  onUpdateGlobal: (patch: Partial<Omit<AppPreferences, "id">>) => Promise<void>;
  onUpdateWidgets: (widgets: DashboardWidgetConfig[]) => Promise<void>;
  onApplyProfile: (profileId: string) => Promise<void>;
  onSaveProfile: (name: string, description?: string) => Promise<CustomizationProfile>;
  onDeleteProfile: (profileId: string) => Promise<void>;
  onResetGlobal: () => Promise<void>;
  onUpdateWorkspaceAppearance: (id: string, patch: WorkspaceAppearance) => Promise<void>;
  onClearWorkspaceAppearance: (id: string) => Promise<void>;
  onUpdateWorkspaceBehavior: (id: string, patch: Partial<WorkspaceBehavior>) => Promise<void>;
  onNotify: (message: string) => void;
}

const LAYOUT_OPTIONS: Array<{ id: LayoutMode; label: string; desc: string }> = [
  { id: "sidebar", label: "Classic sidebar", desc: "Arc & Linear-inspired left rail navigation." },
  { id: "topbar", label: "Top navigation", desc: "Horizontal selector maximizing canvas width." },
  { id: "cards", label: "Card layout", desc: "Visual workspace tiles with stats & quick launch." },
  { id: "compact", label: "Compact layout", desc: "Information-dense view for heavy browsing." },
];

const FONT_OPTIONS: Array<{ id: FontFamily; label: string; sample: string }> = [
  { id: "inter", label: "Sans (Inter)", sample: "Aa" },
  { id: "geometric", label: "Geometric", sample: "Aa" },
  { id: "serif", label: "Editorial Serif", sample: "Aa" },
  { id: "mono", label: "Developer Mono", sample: "{}" },
];

export function CustomizationStudio({
  preferences,
  profiles,
  workspace,
  onUpdateGlobal,
  onUpdateWidgets,
  onApplyProfile,
  onSaveProfile,
  onDeleteProfile,
  onResetGlobal,
  onUpdateWorkspaceAppearance,
  onClearWorkspaceAppearance,
  onUpdateWorkspaceBehavior,
  onNotify,
}: CustomizationStudioProps) {
  const [tab, setTab] = useState<StudioTab>("appearance");
  const [scope, setScope] = useState<StudioScope>("global");
  const [profileName, setProfileName] = useState("");
  const [profileDesc, setProfileDesc] = useState("");
  const [wallpaperError, setWallpaperError] = useState("");
  const [defaultUrlsText, setDefaultUrlsText] = useState(
    (workspace?.behavior.defaultUrls ?? []).join("\n"),
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDefaultUrlsText((workspace?.behavior.defaultUrls ?? []).join("\n"));
  }, [workspace?.id, workspace?.behavior.defaultUrls]);

  const effectiveScope: StudioScope = scope === "workspace" && workspace ? "workspace" : "global";
  const wsOverride = workspace?.appearance ?? {};
  const hasWsOverride = Boolean(
    workspace?.appearance && Object.values(workspace.appearance).some((v) => v !== undefined),
  );

  // Active values displayed by controls depending on selected scope.
  const themeMode: ThemeMode =
    effectiveScope === "workspace"
      ? wsOverride.themeMode ?? preferences.themeMode
      : preferences.themeMode;
  const accentColor =
    effectiveScope === "workspace"
      ? wsOverride.accentColor ?? preferences.accentColor
      : preferences.accentColor;
  const backgroundStyle =
    effectiveScope === "workspace"
      ? wsOverride.backgroundStyle ?? preferences.backgroundStyle
      : preferences.backgroundStyle;
  const gradientPreset =
    effectiveScope === "workspace"
      ? wsOverride.gradientPreset ?? preferences.gradientPreset
      : preferences.gradientPreset;
  const wallpaperDataUrl =
    effectiveScope === "workspace"
      ? wsOverride.wallpaperDataUrl ?? preferences.wallpaperDataUrl
      : preferences.wallpaperDataUrl;
  const wallpaperDim =
    effectiveScope === "workspace"
      ? wsOverride.wallpaperDim ?? preferences.wallpaperDim
      : preferences.wallpaperDim;
  const wallpaperBlur =
    effectiveScope === "workspace"
      ? wsOverride.wallpaperBlur ?? preferences.wallpaperBlur
      : preferences.wallpaperBlur;
  const fontFamily =
    effectiveScope === "workspace"
      ? wsOverride.fontFamily ?? preferences.fontFamily
      : preferences.fontFamily;
  const uiStyle =
    effectiveScope === "workspace"
      ? wsOverride.uiStyle ?? preferences.uiStyle
      : preferences.uiStyle;
  const density =
    effectiveScope === "workspace"
      ? wsOverride.density ?? preferences.density
      : preferences.density;
  const surfaceStyle =
    effectiveScope === "workspace"
      ? wsOverride.surfaceStyle ?? preferences.surfaceStyle
      : preferences.surfaceStyle;
  const sidebarStyle =
    effectiveScope === "workspace"
      ? wsOverride.sidebarStyle ?? preferences.sidebarStyle
      : preferences.sidebarStyle;
  const motion =
    effectiveScope === "workspace"
      ? wsOverride.motion ?? preferences.motion
      : preferences.motion;
  const layout =
    effectiveScope === "workspace"
      ? wsOverride.layout ?? preferences.layout
      : preferences.layout;

  async function patchAppearance(patch: WorkspaceAppearance) {
    if (effectiveScope === "workspace" && workspace) {
      await onUpdateWorkspaceAppearance(workspace.id, patch);
    } else {
      await onUpdateGlobal(patch);
    }
  }

  async function handleWallpaperChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setWallpaperError("");
    try {
      const dataUrl = await readFileAsDataUrl(file);
      await patchAppearance({ backgroundStyle: "wallpaper", wallpaperDataUrl: dataUrl });
      onNotify("Wallpaper updated locally.");
    } catch (err) {
      setWallpaperError(err instanceof Error ? err.message : "Could not load image.");
    } finally {
      event.target.value = "";
    }
  }

  async function handleSaveProfile(event: React.FormEvent) {
    event.preventDefault();
    if (!profileName.trim()) return;
    await onSaveProfile(profileName.trim(), profileDesc.trim() || undefined);
    setProfileName("");
    setProfileDesc("");
    onNotify("Saved current look as a custom profile.");
  }

  function moveWidget(index: number, direction: -1 | 1) {
    const sorted = [...preferences.widgets].sort((a, b) => a.order - b.order);
    const target = index + direction;
    if (target < 0 || target >= sorted.length) return;
    const next = [...sorted];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    void onUpdateWidgets(next.map((w, i) => ({ ...w, order: i })));
  }

  function toggleWidget(id: DashboardWidgetConfig["id"]) {
    const next = preferences.widgets.map((widget) =>
      widget.id === id ? { ...widget, enabled: !widget.enabled } : widget,
    );
    void onUpdateWidgets(next);
  }

  function changeWidgetSize(id: DashboardWidgetConfig["id"], size: WidgetSize) {
    const next = preferences.widgets.map((widget) =>
      widget.id === id ? { ...widget, size } : widget,
    );
    void onUpdateWidgets(next);
  }

  async function handleSaveDefaultUrls() {
    if (!workspace) return;
    const urls = defaultUrlsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    await onUpdateWorkspaceBehavior(workspace.id, { defaultUrls: urls });
    onNotify("Saved default launchpad URLs.");
  }

  const sortedWidgets = [...preferences.widgets].sort((a, b) => a.order - b.order);

  return (
    <section className="studio-container">
      <div className="studio-header">
        <div>
          <span className="eyebrow">CUSTOMIZATION STUDIO</span>
          <h2>Shape your browsing environment</h2>
          <p>Changes preview immediately and save locally to this device.</p>
        </div>

        <div className="scope-switch" role="tablist" aria-label="Customization scope">
          <button
            type="button"
            role="tab"
            aria-selected={effectiveScope === "global"}
            className={effectiveScope === "global" ? "active" : ""}
            onClick={() => setScope("global")}
          >
            Global defaults
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={effectiveScope === "workspace"}
            className={effectiveScope === "workspace" ? "active" : ""}
            disabled={!workspace}
            onClick={() => setScope("workspace")}
          >
            {workspace ? `This space (${workspace.name})` : "No workspace"}
          </button>
        </div>
      </div>

      {effectiveScope === "workspace" && workspace && (
        <div className="studio-scope-banner">
          <div>
            <strong>Workspace override mode</strong>
            <span>
              {hasWsOverride
                ? `Custom settings are overriding global defaults for "${workspace.name}".`
                : `"${workspace.name}" currently inherits global defaults.`}
            </span>
          </div>
          {hasWsOverride && (
            <button
              type="button"
              className="secondary-button compact"
              onClick={() => {
                void onClearWorkspaceAppearance(workspace.id);
                onNotify(`Reset "${workspace.name}" to inherit global appearance.`);
              }}
            >
              <RotateCcw size={14} /> Reset to global
            </button>
          )}
        </div>
      )}

      <div className="studio-tabs" role="tablist">
        <button
          type="button"
          className={tab === "appearance" ? "active" : ""}
          onClick={() => setTab("appearance")}
        >
          <Palette size={15} /> Appearance
        </button>
        <button
          type="button"
          className={tab === "layouts" ? "active" : ""}
          onClick={() => setTab("layouts")}
        >
          <LayoutGrid size={15} /> Layouts
        </button>
        <button
          type="button"
          className={tab === "widgets" ? "active" : ""}
          onClick={() => setTab("widgets")}
        >
          <Sparkles size={15} /> Widgets
        </button>
        <button
          type="button"
          className={tab === "profiles" ? "active" : ""}
          onClick={() => setTab("profiles")}
        >
          <Save size={15} /> Profiles
        </button>
        <button
          type="button"
          className={tab === "behavior" ? "active" : ""}
          onClick={() => setTab("behavior")}
        >
          <SlidersHorizontal size={15} /> Behaviour
        </button>
      </div>

      {tab === "appearance" && (
        <div className="studio-grid">
          <div className="studio-card">
            <h3>Theme mode</h3>
            <p>Choose dark, light, or follow your OS preference.</p>
            <div className="segmented-row">
              {(
                [
                  { id: "dark", label: "Dark", icon: <Moon size={14} /> },
                  { id: "light", label: "Light", icon: <Sun size={14} /> },
                  { id: "system", label: "System", icon: <Monitor size={14} /> },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`segment-btn ${themeMode === item.id ? "active" : ""}`}
                  onClick={() => void patchAppearance({ themeMode: item.id })}
                >
                  {item.icon} {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="studio-card">
            <h3>Accent colour</h3>
            <p>Applied to active indicators, highlights, and primary actions.</p>
            <div className="swatch-row">
              {ACCENT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`color-swatch ${accentColor.toLowerCase() === preset.value.toLowerCase() ? "active" : ""}`}
                  style={{ background: preset.value }}
                  title={preset.label}
                  onClick={() => void patchAppearance({ accentColor: preset.value })}
                />
              ))}
              <label className="custom-color-input" title="Pick custom hex colour">
                <input
                  type="color"
                  value={accentColor}
                  onChange={(event) => void patchAppearance({ accentColor: event.target.value })}
                />
              </label>
              <span className="hex-readout">{accentColor.toUpperCase()}</span>
            </div>
          </div>

          <div className="studio-card span-2">
            <h3>Background & wallpaper</h3>
            <p>Keep it solid, layer a subtle gradient, or upload a local image (max 2 MB).</p>
            <div className="segmented-row">
              {(
                [
                  { id: "solid", label: "Solid" },
                  { id: "gradient", label: "Gradient" },
                  { id: "wallpaper", label: "Wallpaper" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`segment-btn ${backgroundStyle === item.id ? "active" : ""}`}
                  onClick={() => void patchAppearance({ backgroundStyle: item.id })}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {backgroundStyle === "gradient" && (
              <div className="gradient-picker">
                {GRADIENT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`gradient-tile ${gradientPreset === preset.id ? "active" : ""}`}
                    onClick={() => void patchAppearance({ gradientPreset: preset.id })}
                  >
                    <span
                      className="gradient-preview"
                      style={{ backgroundImage: preset.dark, backgroundColor: "#11141c" }}
                    />
                    <span>{preset.label}</span>
                  </button>
                ))}
              </div>
            )}

            {backgroundStyle === "wallpaper" && (
              <div className="wallpaper-controls">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  hidden
                  onChange={(event) => void handleWallpaperChange(event)}
                />
                <div className="wallpaper-actions">
                  <button
                    type="button"
                    className="secondary-button compact"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {wallpaperDataUrl ? <Upload size={14} /> : <ImagePlus size={14} />}
                    {wallpaperDataUrl ? "Replace wallpaper" : "Upload wallpaper"}
                  </button>
                  {wallpaperDataUrl && (
                    <button
                      type="button"
                      className="danger-button compact"
                      onClick={() =>
                        void patchAppearance({ wallpaperDataUrl: undefined, backgroundStyle: "gradient" })
                      }
                    >
                      <Trash2 size={14} /> Remove
                    </button>
                  )}
                </div>
                {wallpaperError && <div className="error-banner">{wallpaperError}</div>}
                <div className="slider-grid">
                  <label className="slider-label">
                    <span>Overlay dim ({Math.round(wallpaperDim * 100)}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={0.85}
                      step={0.05}
                      value={wallpaperDim}
                      onChange={(event) =>
                        void patchAppearance({ wallpaperDim: Number(event.target.value) })
                      }
                    />
                  </label>
                  <label className="slider-label">
                    <span>Backdrop blur ({wallpaperBlur}px)</span>
                    <input
                      type="range"
                      min={0}
                      max={20}
                      step={1}
                      value={wallpaperBlur}
                      onChange={(event) =>
                        void patchAppearance({ wallpaperBlur: Number(event.target.value) })
                      }
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          <div className="studio-card">
            <h3>Typography</h3>
            <p>Tailor readability for prose, dashboards, or code-heavy spaces.</p>
            <div className="font-grid">
              {FONT_OPTIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`font-tile font-${item.id} ${fontFamily === item.id ? "active" : ""}`}
                  onClick={() => void patchAppearance({ fontFamily: item.id })}
                >
                  <strong>{item.sample}</strong>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="studio-card">
            <h3>Geometry & surface</h3>
            <p>Balance crisp architectural lines against soft translucent depth.</p>
            <div className="mini-group">
              <span className="field-caption">UI style</span>
              <div className="segmented-row">
                {(["minimal", "rounded", "sharp"] as UiStyle[]).map((style) => (
                  <button
                    key={style}
                    type="button"
                    className={`segment-btn capitalize ${uiStyle === style ? "active" : ""}`}
                    onClick={() => void patchAppearance({ uiStyle: style })}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>
            <div className="mini-group">
              <span className="field-caption">Surface</span>
              <div className="segmented-row">
                {(["glass", "solid"] as SurfaceStyle[]).map((surf) => (
                  <button
                    key={surf}
                    type="button"
                    className={`segment-btn capitalize ${surfaceStyle === surf ? "active" : ""}`}
                    onClick={() => void patchAppearance({ surfaceStyle: surf })}
                  >
                    {surf}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="studio-card">
            <h3>Density</h3>
            <p>Adjust spacing across cards, rows, and panels.</p>
            <div className="segmented-row">
              {(["compact", "comfortable", "spacious"] as DensityMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={`segment-btn capitalize ${density === mode ? "active" : ""}`}
                  onClick={() => void patchAppearance({ density: mode })}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="studio-card">
            <h3>Sidebar & motion</h3>
            <p>Refine chrome weight and transition intensity.</p>
            <div className="mini-group">
              <span className="field-caption">Sidebar style</span>
              <div className="segmented-row">
                {(["standard", "compact", "translucent"] as SidebarStyle[]).map((sb) => (
                  <button
                    key={sb}
                    type="button"
                    className={`segment-btn capitalize ${sidebarStyle === sb ? "active" : ""}`}
                    onClick={() => void patchAppearance({ sidebarStyle: sb })}
                  >
                    {sb}
                  </button>
                ))}
              </div>
            </div>
            <div className="mini-group">
              <span className="field-caption">Animations</span>
              <div className="segmented-row">
                {(["normal", "reduced", "off"] as MotionPreference[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`segment-btn capitalize ${motion === m ? "active" : ""}`}
                    onClick={() => void patchAppearance({ motion: m })}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "layouts" && (
        <div className="layout-picker-grid">
          {LAYOUT_OPTIONS.map((option) => {
            const active = layout === option.id;
            return (
              <button
                key={option.id}
                type="button"
                className={`layout-option-card ${active ? "active" : ""}`}
                onClick={() => void patchAppearance({ layout: option.id })}
              >
                <div className={`layout-wireframe wf-${option.id}`}>
                  <div className="wf-nav" />
                  <div className="wf-body">
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
                <div className="layout-option-copy">
                  <strong>
                    {option.label}
                    {active && <Check size={14} />}
                  </strong>
                  <span>{option.desc}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {tab === "widgets" && (
        <div className="studio-card">
          <h3>Dashboard widgets</h3>
          <p>Toggle, resize, and reorder widgets without altering your chosen layout.</p>
          <div className="widget-config-list">
            {sortedWidgets.map((widget, index) => (
              <div key={widget.id} className="widget-config-row">
                <label className="widget-check">
                  <input
                    type="checkbox"
                    checked={widget.enabled}
                    onChange={() => toggleWidget(widget.id)}
                  />
                  <span>{widget.label}</span>
                </label>
                <div className="widget-config-controls">
                  <select
                    aria-label={`${widget.label} size`}
                    value={widget.size}
                    onChange={(event) =>
                      changeWidgetSize(widget.id, event.target.value as WidgetSize)
                    }
                  >
                    <option value="sm">Small</option>
                    <option value="md">Medium</option>
                    <option value="lg">Wide</option>
                  </select>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Move ${widget.label} up`}
                    disabled={index === 0}
                    onClick={() => moveWidget(index, -1)}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Move ${widget.label} down`}
                    disabled={index === sortedWidgets.length - 1}
                    onClick={() => moveWidget(index, 1)}
                  >
                    <ArrowDown size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <label className="form-label" style={{ marginTop: "18px" }}>
            Daily focus goal widget text
            <input
              value={preferences.focusGoal}
              onChange={(event) => void onUpdateGlobal({ focusGoal: event.target.value })}
              placeholder="What matters most today?"
              maxLength={120}
            />
          </label>
        </div>
      )}

      {tab === "profiles" && (
        <div className="studio-profiles">
          <div className="profiles-grid">
            {profiles.map((profile) => {
              const active = preferences.activeProfileId === profile.id;
              return (
                <article key={profile.id} className={`profile-card ${active ? "active" : ""}`}>
                  <div className="profile-preview-bar">
                    <span style={{ background: profile.settings.accentColor }} />
                    <span className={`mode-pill ${profile.settings.themeMode}`}>
                      {profile.settings.themeMode}
                    </span>
                    <span className="mode-pill">{profile.settings.layout}</span>
                  </div>
                  <strong>{profile.name}</strong>
                  <p>{profile.description}</p>
                  <div className="profile-actions">
                    <button
                      type="button"
                      className={active ? "primary-button compact" : "secondary-button compact"}
                      onClick={() => {
                        void onApplyProfile(profile.id);
                        onNotify(`Applied "${profile.name}" profile.`);
                      }}
                    >
                      {active ? <Check size={14} /> : null}
                      {active ? "Active" : "Apply"}
                    </button>
                    {!profile.isBuiltIn && (
                      <button
                        type="button"
                        className="icon-button"
                        title="Delete profile"
                        onClick={() => void onDeleteProfile(profile.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <form className="studio-card" onSubmit={(event) => void handleSaveProfile(event)}>
            <h3>Save current look as a profile</h3>
            <p>Reuse your theme, layout, font, and surface preferences in one click.</p>
            <div className="form-grid">
              <label className="form-label">
                Profile name
                <input
                  value={profileName}
                  onChange={(event) => setProfileName(event.target.value)}
                  placeholder="e.g. Late Night Coding"
                  maxLength={40}
                />
              </label>
              <label className="form-label">
                Description
                <input
                  value={profileDesc}
                  onChange={(event) => setProfileDesc(event.target.value)}
                  placeholder="Optional short note"
                  maxLength={90}
                />
              </label>
            </div>
            <div className="profile-form-actions">
              <button
                type="button"
                className="secondary-button compact"
                onClick={() => {
                  void onResetGlobal();
                  onNotify("Reset global appearance to TabSpace defaults.");
                }}
              >
                <RotateCcw size={14} /> Reset all defaults
              </button>
              <button className="primary-button compact" disabled={!profileName.trim()}>
                <Save size={14} /> Save profile
              </button>
            </div>
          </form>
        </div>
      )}

      {tab === "behavior" && (
        <div className="studio-card">
          <h3>Workspace behaviour</h3>
          <p>
            {workspace
              ? `Configure startup, autosave, and defaults for "${workspace.name}".`
              : "Select a workspace to configure its behaviour."}
          </p>
          {workspace && (
            <div className="behavior-form">
              <div className="form-grid">
                <label className="form-label">
                  Default layout override
                  <select
                    value={workspace.behavior.defaultLayout}
                    onChange={(event) =>
                      void onUpdateWorkspaceBehavior(workspace.id, {
                        defaultLayout: event.target.value as LayoutMode | "inherit",
                      })
                    }
                  >
                    <option value="inherit">Inherit global</option>
                    <option value="sidebar">Classic sidebar</option>
                    <option value="topbar">Top navigation</option>
                    <option value="cards">Card layout</option>
                    <option value="compact">Compact layout</option>
                  </select>
                </label>

                <label className="form-label">
                  Start page
                  <select
                    value={workspace.behavior.startPage}
                    onChange={(event) =>
                      void onUpdateWorkspaceBehavior(workspace.id, {
                        startPage: event.target.value as StartPage,
                      })
                    }
                  >
                    <option value="overview">Overview</option>
                    <option value="tabs">Saved tabs</option>
                    <option value="collections">Collections</option>
                  </select>
                </label>

                <label className="form-label">
                  Auto-save interval (minutes, 0 = off)
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={workspace.behavior.autoSaveMinutes}
                    onChange={(event) =>
                      void onUpdateWorkspaceBehavior(workspace.id, {
                        autoSaveMinutes: Math.max(0, Number(event.target.value) || 0),
                      })
                    }
                  />
                </label>

                <label className="form-label">
                  Inactive tab warning (days)
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={workspace.behavior.inactiveTabDays}
                    onChange={(event) =>
                      void onUpdateWorkspaceBehavior(workspace.id, {
                        inactiveTabDays: Math.max(1, Number(event.target.value) || 7),
                      })
                    }
                  />
                </label>

                <label className="form-label">
                  Startup behaviour
                  <select
                    value={workspace.behavior.startupBehavior}
                    onChange={(event) =>
                      void onUpdateWorkspaceBehavior(workspace.id, {
                        startupBehavior: event.target.value as StartupBehavior,
                      })
                    }
                  >
                    <option value="restore-last">Restore last session</option>
                    <option value="open-defaults">Open default URLs</option>
                    <option value="do-nothing">Do nothing</option>
                  </select>
                </label>
              </div>

              <label className="toggle-row">
                <div>
                  <strong>Workspace notifications</strong>
                  <span>Enable subtle reminders for snapshots and inactive tabs.</span>
                </div>
                <input
                  type="checkbox"
                  checked={workspace.behavior.notificationsEnabled}
                  onChange={(event) =>
                    void onUpdateWorkspaceBehavior(workspace.id, {
                      notificationsEnabled: event.target.checked,
                    })
                  }
                />
              </label>

              <label className="form-label">
                Default launchpad URLs (one per line)
                <textarea
                  rows={3}
                  value={defaultUrlsText}
                  onChange={(event) => setDefaultUrlsText(event.target.value)}
                  placeholder={"https://github.com\nhttps://developer.mozilla.org"}
                />
              </label>
              <div>
                <button
                  type="button"
                  className="secondary-button compact"
                  onClick={() => void handleSaveDefaultUrls()}
                >
                  <Save size={14} /> Save launchpad URLs
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
