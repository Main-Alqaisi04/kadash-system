import type { Kind } from "@/lib/permissions";

type TreeUser = { id: string; managerId: string | null; kind: Kind; fullName: string };

export type TreeNode<T extends TreeUser> = {
  user: T;
  children: TreeNode<T>[];
  /** everyone under this person (direct and indirect) */
  teamSize: number;
};

const KIND_ORDER: Record<Kind, number> = { admin: 0, manager: 1, employee: 2 };
const byKindThenName = (a: TreeUser, b: TreeUser) =>
  KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.fullName.localeCompare(b.fullName, "ar");

/**
 * The reporting tree (decision 55): admins without a manager are the roots; everyone sits under his
 * direct manager; non-admins without a manager are returned apart, for "بدون مدير مباشر".
 */
export function buildTree<T extends TreeUser>(users: T[]): { roots: TreeNode<T>[]; unassigned: TreeNode<T>[] } {
  const ids = new Set(users.map((u) => u.id));
  const kids = new Map<string, T[]>();
  for (const u of users)
    if (u.managerId && ids.has(u.managerId)) (kids.get(u.managerId) ?? kids.set(u.managerId, []).get(u.managerId)!).push(u);

  const seen = new Set<string>();
  const node = (u: T): TreeNode<T> => {
    seen.add(u.id);
    const children = (kids.get(u.id) ?? []).filter((c) => !seen.has(c.id)).sort(byKindThenName).map(node);
    return { user: u, children, teamSize: children.reduce((n, c) => n + 1 + c.teamSize, 0) };
  };

  const top = users.filter((u) => !u.managerId || !ids.has(u.managerId)).sort(byKindThenName);
  return {
    roots: top.filter((u) => u.kind === "admin").map(node),
    unassigned: top.filter((u) => u.kind !== "admin").map(node),
  };
}

/** The matching people plus every manager above them, so a search still shows where each person sits. */
export function withAncestors(users: TreeUser[], matches: Set<string>): Set<string> {
  const byId = new Map(users.map((u) => [u.id, u]));
  const out = new Set<string>();
  for (const id of matches) {
    let cur = byId.get(id);
    const guard = new Set<string>();
    while (cur && !guard.has(cur.id)) {
      guard.add(cur.id);
      out.add(cur.id);
      cur = cur.managerId ? byId.get(cur.managerId) : undefined;
    }
  }
  return out;
}
