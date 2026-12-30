import { useRef, useState } from "react";
import { readFileAsDataUrl } from "../services/customization";
import { ACCENT_PRESETS, ICON_OPTIONS } from "../database/defaults";
import { createWorkspace, updateWorkspace } from "../services/workspaces";
import type { Workspace, WorkspaceTemplate } from "../types";
import { Modal } from "./Modal";
import { WorkspaceIcon } from "./WorkspaceIcon";

interface Props {
  space?: Workspace;
  templates: WorkspaceTemplate[];
  spaces: Workspace[];
  startWith?: string;
  onClose: () => void;
  onSaved: (space: Workspace) => void;
}

export const SPACE_COLORS = ["#f0657a", "#f08a3c", "#e0b02e", "#58b368", "#22a6a1", "#3f8ff0", "#7a6cf0", "#c766d9", ...ACCENT_PRESETS.slice(-1).map((preset) => preset.value)];

export function SpaceDialog({ space, templates, spaces, startWith, onClose, onSaved }: Props) {
  const first = templates.find((item) => item.id === startWith);
  const [name, setName] = useState(space?.name ?? first?.name ?? "");
  const [description, setDescription] = useState(space?.description ?? first?.description ?? "");
  const [color, setColor] = useState(space?.color ?? first?.color ?? SPACE_COLORS[5]);
  const [icon, setIcon] = useState(space?.icon ?? first?.icon ?? "folder");
  const [isPrivate, setPrivate] = useState(space?.isPrivate ?? false);
  const [templateId, setTemplateId] = useState(first?.id ?? "");
  const [parentId, setParentId] = useState(space?.parentId ?? "");
  const [cover, setCover] = useState(space?.coverImage);
  const [keepFor, setKeepFor] = useState(space?.expiresAt ? "same" : "");
  const file = useRef<HTMLInputElement>(null);
  // One level deep: a space with its own sub-spaces can't go inside another.
  const parents = spaces.filter((item) => !item.parentId && item.id !== space?.id);
  const hasChildren = Boolean(space && spaces.some((item) => item.parentId === space.id));
  const [error, setError] = useState("");

  function pickTemplate(id: string) {
    const template = templates.find((item) => item.id === id);
    setTemplateId(id);
    if (!template) return;
    setName(template.name);
    setDescription(template.description);
    setIcon(template.icon);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const expiresAt = keepFor === "same" ? space?.expiresAt : keepFor ? Date.now() + Number(keepFor) * 86_400_000 : undefined;
    const fields = { name, description: description.trim(), color, icon, isPrivate, parentId: parentId || null, coverImage: cover, expiresAt };
    try {
      onSaved(space ? await updateWorkspace(space.id, fields) : await createWorkspace({ ...fields, templateId: templateId || undefined }));
      onClose();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The space couldn't be saved.");
    }
  }

  return (
    <Modal label={space ? "Edit space" : "New space"} onClose={onClose}>
      <form className="form" style={{ "--space": color } as React.CSSProperties} onSubmit={(event) => void submit(event)}>
        <h2>{space ? "Edit space" : "New space"}</h2>
        {!space && (
          <label>Start from
            <select value={templateId} onChange={(event) => pickTemplate(event.target.value)}>
              <option value="">An empty space</option>
              {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
            </select>
          </label>
        )}
        <label>Name<input autoFocus value={name} maxLength={60} onChange={(event) => setName(event.target.value)} /></label>
        <label>What it's for<input value={description} maxLength={200} onChange={(event) => setDescription(event.target.value)} /></label>
        <ColorPicker value={color} onChange={setColor} />
        <fieldset>
          <legend>Icon</legend>
          <div className="choices">
            {ICON_OPTIONS.map((option) => (
              <button key={option} type="button" className="icon-choice" aria-label={option.replace("-", " ")} aria-pressed={icon === option} onClick={() => setIcon(option)}>
                <WorkspaceIcon name={option} size={18} />
              </button>
            ))}
          </div>
        </fieldset>
        {parents.length > 0 && !hasChildren && (
          <label>Inside
            <select value={parentId} onChange={(event) => setParentId(event.target.value)}>
              <option value="">On its own</option>
              {parents.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        )}
        <label>Keep it
          <select value={keepFor} onChange={(event) => setKeepFor(event.target.value)}>
            <option value="">Until I archive it</option>
            {space?.expiresAt && <option value="same">Until {new Date(space.expiresAt).toLocaleDateString()}</option>}
            <option value="1">For a day</option><option value="7">For a week</option><option value="30">For a month</option>
          </select>
          {keepFor && <small>Then it archives itself. Nothing is deleted.</small>}
        </label>
        <fieldset>
          <legend>Cover picture</legend>
          {cover && <img className="cover-preview" src={cover} alt="" />}
          <div className="choices">
            <button type="button" className="button small" onClick={() => file.current?.click()}>{cover ? "Change" : "Choose a picture"}</button>
            {cover && <button type="button" className="button small" onClick={() => setCover(undefined)}>Remove</button>}
          </div>
          <input ref={file} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif" data-testid="cover-file" onChange={(event) => { const chosen = event.target.files?.[0]; event.target.value = ""; if (chosen) readFileAsDataUrl(chosen).then(setCover, (problem: Error) => setError(problem.message)); }} />
        </fieldset>
        <label className="check">
          <input type="checkbox" checked={isPrivate} onChange={(event) => setPrivate(event.target.checked)} />
          <span>Private<small>No automatic snapshots, and left out of search.</small></span>
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="button primary" disabled={!name.trim()}>{space ? "Save changes" : "Create space"}</button>
        </div>
      </form>
    </Modal>
  );
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  return (
    <fieldset>
      <legend>Colour</legend>
      <div className="choices">
        {SPACE_COLORS.map((color) => (
          <button key={color} type="button" className="swatch" style={{ background: color }} aria-label={`Colour ${color}`} aria-pressed={value.toLowerCase() === color} onClick={() => onChange(color)} />
        ))}
        <input type="color" aria-label="Any other colour" title="Any other colour" value={value} onChange={(event) => onChange(event.target.value)} />
      </div>
    </fieldset>
  );
}
