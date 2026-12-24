import type { EventCategory, EventClient, TeamMember } from "../../types";
import { MAX_CATEGORY_LENGTH } from "./eventCategories";
import { cleanClientName } from "./eventClients";

/**
 * The rules for adding and renaming team members, clients and event categories
 * in Cash Distribution. Each function only decides: it returns the new list, or
 * says no (with a message to show, or none when the screen stays quiet).
 * The screen keeps its own state, toasts and saving.
 */

/** Nothing to do, or refused. A message is shown to the person when present. */
export type Refused = { ok: false; message?: string };

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const cleanCategoryName = (value: string) => value.trim().replace(/\s+/g, " ");

export function planAddTeamMember(
  teamMembers: TeamMember[],
  rawName: string,
  now: number,
  id: string
): Refused | { ok: true; member: TeamMember; members: TeamMember[] } {
  const name = rawName.trim();
  if (!name) return { ok: false };

  if (teamMembers.some(member => sameName(member.name, name))) {
    return { ok: false, message: "This team member already exists." };
  }

  const member: TeamMember = { id, name, createdAt: now, updatedAt: now };

  return { ok: true, member, members: [...teamMembers, member] };
}

export function planRenameTeamMember(
  teamMembers: TeamMember[],
  id: string,
  rawName: string,
  now: number
): Refused | { ok: true; members: TeamMember[] } {
  const name = rawName.trim();
  if (!name) return { ok: false };

  if (teamMembers.some(member => member.id !== id && sameName(member.name, name))) {
    return { ok: false, message: "Another team member already has that name." };
  }

  return {
    ok: true,
    members: teamMembers.map(member =>
      member.id === id ? { ...member, name, updatedAt: now } : member
    )
  };
}

export function planAddClient(
  clients: EventClient[],
  rawName: string,
  now: number,
  id: string
): Refused | { ok: true; clients: EventClient[] } {
  const name = cleanClientName(rawName);
  if (!name) return { ok: false };

  if (clients.some(item => sameName(item.name, name))) {
    return { ok: false, message: "This client already exists." };
  }

  return {
    ok: true,
    clients: [...clients, { id, name, createdAt: now, updatedAt: now }]
  };
}

export function planRenameClient(
  clients: EventClient[],
  id: string,
  rawName: string,
  now: number
): Refused | { ok: true; clients: EventClient[]; oldName: string; name: string } {
  const name = cleanClientName(rawName);
  const current = clients.find(item => item.id === id);
  if (!name || !current) return { ok: false };

  if (clients.some(item => item.id !== id && sameName(item.name, name))) {
    return { ok: false, message: "Another client already has that name." };
  }

  return {
    ok: true,
    oldName: current.name,
    name,
    clients: clients.map(item =>
      item.id === id ? { ...item, name, updatedAt: now } : item
    )
  };
}

export function planAddCategory(
  categories: EventCategory[],
  rawName: string,
  emoji: string,
  now: number,
  id: string
): Refused | { ok: true; categories: EventCategory[] } {
  const name = cleanCategoryName(rawName);
  if (!name) return { ok: false };

  if (name.length > MAX_CATEGORY_LENGTH) {
    return {
      ok: false,
      message: `Category names can be up to ${MAX_CATEGORY_LENGTH} characters.`
    };
  }

  if (categories.some(item => sameName(item.name, name))) {
    return { ok: false, message: "This category already exists." };
  }

  return {
    ok: true,
    categories: [
      ...categories,
      { id, name, emoji: emoji || undefined, createdAt: now, updatedAt: now }
    ]
  };
}

export function planRenameCategory(
  categories: EventCategory[],
  id: string,
  rawName: string,
  emoji: string,
  now: number
): Refused | { ok: true; categories: EventCategory[]; oldName: string; name: string } {
  const name = cleanCategoryName(rawName);
  const current = categories.find(item => item.id === id);
  if (!name || !current) return { ok: false };

  if (name.length > MAX_CATEGORY_LENGTH) {
    return {
      ok: false,
      message: `Category names can be up to ${MAX_CATEGORY_LENGTH} characters.`
    };
  }

  if (categories.some(item => item.id !== id && sameName(item.name, name))) {
    return { ok: false, message: "Another category already has that name." };
  }

  return {
    ok: true,
    oldName: current.name,
    name,
    categories: categories.map(item =>
      item.id === id ? { ...item, name, emoji, updatedAt: now } : item
    )
  };
}
