import { db } from "../database/db";
import { createWorkspace } from "./workspaces";

export const KITS = [
  { id: "student", name: "Student", detail: "Semester, Research and Personal", spaces: [["University", "tpl-university"], ["Research", "tpl-research"], ["Personal", ""]] },
  { id: "developer", name: "Developer", detail: "Development, Learning and Personal", spaces: [["Development", "tpl-software-dev"], ["Learning", "tpl-research"], ["Personal", ""]] },
  { id: "researcher", name: "Researcher", detail: "Research, Writing and Personal", spaces: [["Research", "tpl-research"], ["Writing", "tpl-content"], ["Personal", ""]] },
  { id: "professional", name: "Professional", detail: "Operations, Clients and Personal", spaces: [["Operations", "tpl-business"], ["Clients", "tpl-freelance"], ["Personal", ""]] },
] as const;

const PLAIN = { color: "#e5a65e", icon: "coffee" };

/** Sets up spaces for someone new. Only the untouched example spaces make way for them. */
export async function applyKit(kitId: string, inUse: Set<string>): Promise<string> {
  const kit = KITS.find((item) => item.id === kitId);
  if (!kit) throw new Error("That setup no longer exists.");
  const before = await db.workspaces.toArray();
  const made: string[] = [];
  for (const [name, templateId] of kit.spaces) {
    made.push((await createWorkspace({ name, ...(templateId ? { templateId } : PLAIN) })).id);
  }
  for (const space of before) {
    const examples = ["Development", "Research", "Personal"].includes(space.name) && space.createdAt === space.updatedAt;
    if (!examples || inUse.has(space.id)) continue;
    const counts = await Promise.all([db.tabs, db.tasks, db.notes, db.sessions, db.collections, db.parked].map((table) => table.where("workspaceId").equals(space.id).count()));
    if (counts.every((count) => count === 0)) {
      await db.activity.where("workspaceId").equals(space.id).delete();
      await db.workspaces.delete(space.id);
    }
  }
  return made[0];
}

/** Archives temporary spaces whose time is up. Nothing in them is deleted. */
export async function archiveExpired(now = Date.now()): Promise<number> {
  return db.workspaces.filter((space) => Boolean(space.expiresAt && space.expiresAt <= now && !space.isArchived))
    .modify((space) => { space.isArchived = true; space.isPinned = false; space.expiresAt = undefined; });
}
