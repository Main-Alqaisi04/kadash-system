import type { Kind } from "@/lib/permissions";

type TreeUser = { id: string; managerIds: string[]; kind: Kind; fullName: string };

export type TreeNode<T extends TreeUser> = {
  user: T;
  /** the manager this branch hangs under (null at the top): needed to move the person from there */
  parentId: string | null;
  children: TreeNode<T>[];
  /** everyone under this person (direct and indirect, each counted once) */
  teamSize: number;
};

const KIND_ORDER: Record<Kind, number> = { admin: 0, manager: 1, employee: 2 };
const byKindThenName = (a: TreeUser, b: TreeUser) =>
  KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.fullName.localeCompare(b.fullName, "ar");

/**
 * The reporting tree: admins without a manager are the roots; everyone sits under each of his direct managers
 * (a person with two managers shows under both); non-admins without a manager are returned apart.
 */
export function buildTree<T extends TreeUser>(users: T[]): { roots: TreeNode<T>[]; unassigned: TreeNode<T>[] } {
  const ids = new Set(users.map((u) => u.id));
  const kids = new Map<string, T[]>();
  for (const u of users)
    for (const m of u.managerIds)
      if (ids.has(m)) (kids.get(m) ?? kids.set(m, []).get(m)!).push(u);

  const below = new Map<string, Set<string>>();
  const node = (u: T, parentId: string | null, path: Set<string>): TreeNode<T> => {
    const next = new Set(path).add(u.id);
    const children = (kids.get(u.id) ?? []).filter((c) => !next.has(c.id)).sort(byKindThenName).map((c) => node(c, u.id, next));
    const all = below.get(u.id) ?? new Set<string>();
    for (const c of children) {
      all.add(c.user.id);
      below.get(c.user.id)?.forEach((x) => all.add(x));
    }
    below.set(u.id, all);
    return { user: u, parentId, children, teamSize: all.size };
  };

  const hasManager = (u: T) => u.managerIds.some((m) => ids.has(m));
  const top = users.filter((u) => !hasManager(u)).sort(byKindThenName);
  return {
    roots: top.filter((u) => u.kind === "admin").map((u) => node(u, null, new Set())),
    unassigned: top.filter((u) => u.kind !== "admin").map((u) => node(u, null, new Set())),
  };
}

/** The matching people plus every manager above them, so a search still shows where each person sits. */
export function withAncestors(users: TreeUser[], matches: Set<string>): Set<string> {
  const byId = new Map(users.map((u) => [u.id, u]));
  const out = new Set<string>();
  const stack = [...matches];
  while (stack.length) {
    const id = stack.pop()!;
    if (out.has(id)) continue;
    out.add(id);
    for (const m of byId.get(id)?.managerIds ?? []) stack.push(m);
  }
  return out;
}
