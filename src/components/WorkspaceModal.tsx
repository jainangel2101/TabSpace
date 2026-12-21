import { useState } from "react";
import { Check, Layers3, Plus, X } from "lucide-react";
import { ACCENT_PRESETS, ICON_OPTIONS } from "../database/defaults";
import type { Workspace, WorkspaceTemplate } from "../types";
import type { CreateWorkspaceInput } from "../services/workspaces";
import { WorkspaceIcon } from "./WorkspaceIcon";

interface WorkspaceModalProps {
  mode: "create" | "edit";
  initial?: Workspace;
  templates: WorkspaceTemplate[];
  onClose: () => void;
  onSubmitCreate: (input: CreateWorkspaceInput) => Promise<void>;
  onSubmitEdit: (
    id: string,
    patch: { name: string; description?: string; color: string; icon: string; isPrivate: boolean },
  ) => Promise<void>;
}

export function WorkspaceModal({
  mode,
  initial,
  templates,
  onClose,
  onSubmitCreate,
  onSubmitEdit,
}: WorkspaceModalProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [color, setColor] = useState(initial?.color ?? ACCENT_PRESETS[0].value);
  const [icon, setIcon] = useState(initial?.icon ?? "folder");
  const [isPrivate, setIsPrivate] = useState(initial?.isPrivate ?? false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  function handleSelectTemplate(tpl: WorkspaceTemplate) {
    if (selectedTemplateId === tpl.id) {
      setSelectedTemplateId("");
      return;
    }
    setSelectedTemplateId(tpl.id);
    if (!name.trim()) setName(tpl.name);
    if (!description.trim()) setDescription(tpl.description);
    setColor(tpl.color);
    setIcon(tpl.icon);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError("Give this workspace a name.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      if (mode === "create") {
        await onSubmitCreate({
          name: name.trim(),
          description: description.trim() || undefined,
          color,
          icon,
          isPrivate,
          templateId: selectedTemplateId || undefined,
        });
      } else if (initial) {
        await onSubmitEdit(initial.id, {
          name: name.trim(),
          description: description.trim() || undefined,
          color,
          icon,
          isPrivate,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save workspace.");
      setSubmitting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form className="modal modal-wide" onSubmit={(event) => void handleSubmit(event)}>
        <div className="modal-title">
          <div>
            <span className="eyebrow">{mode === "create" ? "NEW ENVIRONMENT" : "EDIT SPACE"}</span>
            <h2>{mode === "create" ? "Create workspace" : `Edit ${initial?.name}`}</h2>
          </div>
          <button type="button" className="icon-button" aria-label="Close modal" onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        {error && <div className="error-banner">{error}</div>}

        {mode === "create" && templates.length > 0 && (
          <div className="field-block">
            <span className="field-caption">Start from a template (optional)</span>
            <div className="template-strip">
              {templates.map((tpl) => {
                const active = selectedTemplateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    className={`template-chip ${active ? "active" : ""}`}
                    onClick={() => handleSelectTemplate(tpl)}
                  >
                    <span className="template-chip-icon" style={{ color: tpl.color }}>
                      <WorkspaceIcon name={tpl.icon} size={14} />
                    </span>
                    <span>{tpl.name}</span>
                    {active && <Check size={12} />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="form-grid">
          <label className="form-label">
            Workspace name
            <input
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Semester Project"
              maxLength={60}
            />
          </label>
          <label className="form-label">
            Description
            <input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What belongs in this space?"
              maxLength={120}
            />
          </label>
        </div>

        <div className="field-block">
          <span className="field-caption">Accent colour</span>
          <div className="swatch-row">
            {ACCENT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`color-swatch ${color.toLowerCase() === preset.value.toLowerCase() ? "active" : ""}`}
                style={{ background: preset.value }}
                title={preset.label}
                aria-label={`Select ${preset.label} accent`}
                onClick={() => setColor(preset.value)}
              />
            ))}
            <label className="custom-color-input" title="Custom hex colour">
              <input
                type="color"
                value={color}
                onChange={(event) => setColor(event.target.value)}
                aria-label="Custom accent colour"
              />
            </label>
          </div>
        </div>

        <div className="field-block">
          <span className="field-caption">Icon</span>
          <div className="icon-picker-grid">
            {ICON_OPTIONS.map((iconKey) => (
              <button
                key={iconKey}
                type="button"
                className={`icon-choice ${icon === iconKey ? "active" : ""}`}
                aria-label={`Icon ${iconKey}`}
                onClick={() => setIcon(iconKey)}
              >
                <WorkspaceIcon name={iconKey} size={15} />
              </button>
            ))}
          </div>
        </div>

        <label className="toggle-row">
          <div>
            <strong>Private workspace</strong>
            <span>Marks this space as private in local workspace settings.</span>
          </div>
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(event) => setIsPrivate(event.target.checked)}
          />
        </label>

        <div className="modal-actions">
          <button type="button" className="secondary-button compact" onClick={onClose}>
            Cancel
          </button>
          <button className="primary-button compact" disabled={!name.trim() || submitting}>
            {mode === "create" ? <Plus size={15} /> : <Layers3 size={15} />}
            {mode === "create" ? "Create workspace" : "Save changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
