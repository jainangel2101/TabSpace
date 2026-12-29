import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { db } from "../database/db";
import { BUILT_IN_PROFILES } from "../database/defaults";
import { isSupportedUrl } from "../services/browser";
import { clearWorkspaceAppearance, readFileAsDataUrl, updatePreferences, updateWorkspaceAppearance, validateWallpaperFile } from "../services/customization";
import { updateWorkspace } from "../services/workspaces";
import type { AppearanceSettings, EffectiveAppearance, Workspace, WorkspaceBehavior } from "../types";
import { SiteRules } from "./SiteRules";
import { ColorPicker } from "./SpaceDialog";

interface Props {
  space: Workspace;
  look: EffectiveAppearance;
  onClose: () => void;
  onError: (error: unknown) => void;
}

type Option<T extends string> = [T, string];

function Segments<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Option<T>[]; onChange: (value: T) => void }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="segments">
        {options.map(([id, name]) => (
          <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>{name}</button>
        ))}
      </div>
    </fieldset>
  );
}

/** Changes apply as you make them: the page behind is the preview. */
export function Studio({ space, look, onClose, onError }: Props) {
  const [everywhere, setEverywhere] = useState(false);
  const [urls, setUrls] = useState(space.behavior.defaultUrls.join("\n"));
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => setUrls(space.behavior.defaultUrls.join("\n")), [space.id]);

  async function apply(patch: Partial<AppearanceSettings>) {
    try {
      if (everywhere) {
        await updatePreferences(patch);
        // This space should show the shared choice too.
        await db.workspaces.update(space.id, (row) => {
          for (const key of Object.keys(patch) as Array<keyof AppearanceSettings>) delete row.appearance?.[key];
        });
      } else await updateWorkspaceAppearance(space.id, patch);
      if (patch.layout && space.behavior.defaultLayout !== "inherit") await behave({ defaultLayout: "inherit" });
    } catch (error) { onError(error); }
  }
  const behave = (patch: Partial<WorkspaceBehavior>) => updateWorkspace(space.id, { behavior: patch }).then(() => undefined, onError);

  async function chooseWallpaper(chosen?: File) {
    if (!chosen) return;
    const problem = validateWallpaperFile(chosen);
    if (problem) return onError(new Error(problem));
    await apply({ wallpaperDataUrl: await readFileAsDataUrl(chosen), backgroundStyle: "wallpaper" });
  }

  const { behavior } = space;
  return (
    <aside className="studio" aria-label="Customise">
      <header>
        <h2>Customise</h2>
        <button type="button" className="icon-button" aria-label="Close" onClick={onClose}><X size={18} /></button>
      </header>
      <div className="form">
        <ColorPicker value={space.color} onChange={(color) => void updateWorkspace(space.id, { color }).catch(onError)} />

        <Segments label="Apply the look below to" value={everywhere ? "all" : "one"} options={[["one", space.name], ["all", "Every space"]]} onChange={(value) => setEverywhere(value === "all")} />
        <fieldset>
          <legend>Ready-made looks</legend>
          <div className="segments">
            {BUILT_IN_PROFILES.map(({ id, name, settings }) => (
              <button key={id} type="button" onClick={() => {
                const { themeMode, fontFamily, uiStyle, density, motion, layout } = settings;
                void apply({ themeMode, fontFamily, uiStyle, density, motion, layout, backgroundStyle: settings.backgroundStyle });
              }}>{name}</button>
            ))}
          </div>
        </fieldset>
        <Segments label="Brightness" value={look.themeMode} options={[["dark", "Dark"], ["light", "Light"], ["system", "Match device"]]} onChange={(themeMode) => void apply({ themeMode })} />
        <Segments label="Backdrop" value={look.backgroundStyle} options={[["solid", "Plain"], ["gradient", "Glow"], ["wallpaper", "Picture"]]} onChange={(backgroundStyle) => {
          if (backgroundStyle === "wallpaper" && !look.wallpaperDataUrl) file.current?.click();
          else void apply({ backgroundStyle });
        }} />
        <input ref={file} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => { void chooseWallpaper(event.target.files?.[0]); event.target.value = ""; }} />
        {look.backgroundStyle === "wallpaper" && (
          <>
            <button type="button" className="button small" onClick={() => file.current?.click()}>Choose another picture</button>
            <label>Dim<input type="range" min={0} max={0.85} step={0.05} value={look.wallpaperDim} onChange={(event) => void apply({ wallpaperDim: Number(event.target.value) })} /></label>
            <label>Blur<input type="range" min={0} max={20} value={look.wallpaperBlur} onChange={(event) => void apply({ wallpaperBlur: Number(event.target.value) })} /></label>
          </>
        )}
        <Segments label="Lettering" value={look.fontFamily} options={[["inter", "TabSpace"], ["geometric", "Device"], ["serif", "Serif"], ["mono", "Mono"]]} onChange={(fontFamily) => void apply({ fontFamily })} />
        <Segments label="Corners" value={look.uiStyle} options={[["sharp", "Sharp"], ["minimal", "Soft"], ["rounded", "Round"]]} onChange={(uiStyle) => void apply({ uiStyle })} />
        <Segments label="Spacing" value={look.density} options={[["compact", "Tight"], ["comfortable", "Regular"], ["spacious", "Airy"]]} onChange={(density) => void apply({ density })} />
        <Segments label="Spaces" value={look.layout === "topbar" ? "topbar" : "sidebar"} options={[["sidebar", "On the side"], ["topbar", "Along the top"]]} onChange={(layout) => void apply({ layout })} />
        <Segments label="Motion" value={look.motion} options={[["normal", "Full"], ["reduced", "Less"], ["off", "None"]]} onChange={(motion) => void apply({ motion })} />

        {look.hasWorkspaceOverride && (
          <button type="button" className="button" onClick={() => void clearWorkspaceAppearance(space.id).catch(onError)}>Go back to the shared look</button>
        )}

        <h3>How {space.name} behaves</h3>
        <label>When you switch here and it isn't open
          <select value={behavior.startupBehavior} onChange={(event) => void behave({ startupBehavior: event.target.value as WorkspaceBehavior["startupBehavior"] })}>
            <option value="restore-last">Bring back the last session</option>
            <option value="open-defaults">Open the starting pages</option>
            <option value="do-nothing">Open an empty window</option>
          </select>
        </label>
        <label>Starting pages, one per line
          <textarea rows={3} value={urls} placeholder="https://" onChange={(event) => setUrls(event.target.value)} onBlur={() => {
            const lines = urls.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => (/^[a-z]+:/i.test(line) ? line : `https://${line}`));
            const valid = lines.filter((line) => isSupportedUrl(line) && URL.canParse(line));
            if (valid.length < lines.length) onError(new Error("Some starting pages weren't web addresses, so they were left out."));
            setUrls(valid.join("\n"));
            void behave({ defaultUrls: valid });
          }} />
        </label>
        <SiteRules space={space} onError={onError} />
        <label>Take a snapshot
          <select value={behavior.autoSaveMinutes} disabled={space.isPrivate} onChange={(event) => void behave({ autoSaveMinutes: Number(event.target.value) })}>
            {[...new Set([1, 2, 5, 10, 30, 60, behavior.autoSaveMinutes])].filter(Boolean).sort((a, b) => a - b).map((minutes) => (
              <option key={minutes} value={minutes}>{minutes === 1 ? "Every minute" : `Every ${minutes} minutes`}</option>
            ))}
            <option value={0}>Only when I ask</option>
          </select>
          {space.isPrivate && <small>Private spaces never take automatic snapshots.</small>}
        </label>
        <label>Call a kept link idle after
          <select value={behavior.inactiveTabDays} onChange={(event) => void behave({ inactiveTabDays: Number(event.target.value) })}>
            {[...new Set([3, 7, 14, 30, 90, behavior.inactiveTabDays])].sort((a, b) => a - b).map((days) => <option key={days} value={days}>{days} days</option>)}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={behavior.notificationsEnabled} onChange={async (event) => {
            if (!event.target.checked) return behave({ notificationsEnabled: false });
            const allowed = await browser.permissions.request({ permissions: ["notifications"] });
            if (allowed) await behave({ notificationsEnabled: true });
            else onError(new Error("Reminders need permission to show notifications."));
          }} />
          <span>Remind me about idle links<small>At most once a day.</small></span>
        </label>
      </div>
    </aside>
  );
}
