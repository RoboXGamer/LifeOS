import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { authComponent } from "../auth";

type DatabaseCtx = QueryCtx | MutationCtx;
export type WorkspaceRole = "owner" | "manager" | "member";

export function workspaceMembership(
  ctx: DatabaseCtx,
  workspaceId: Doc<"workspaces">["_id"],
  profileId: Doc<"profiles">["_id"],
) {
  return ctx.db
    .query("workspaceMembers")
    .withIndex("by_workspaceId_and_profileId", (q) =>
      q.eq("workspaceId", workspaceId).eq("profileId", profileId),
    )
    .unique();
}

export async function workspaceRole(
  ctx: DatabaseCtx,
  workspace: Doc<"workspaces">,
  profile: Doc<"profiles">,
): Promise<WorkspaceRole | undefined> {
  if (profile.suspended || (workspace.shared && profile.isAnonymous)) return;
  if (workspace.ownerId === profile._id) return "owner";
  if (!workspace.shared || workspace.archived) return;
  return (await workspaceMembership(ctx, workspace._id, profile._id))?.role;
}

export async function findWorkspaceAccess(
  ctx: DatabaseCtx,
  workspaceId: Doc<"workspaces">["_id"],
) {
  const profile = await currentProfile(ctx);
  if (!profile) return null;
  const workspace = await ctx.db.get("workspaces", workspaceId);
  const role = workspace && (await workspaceRole(ctx, workspace, profile));
  return workspace && role ? { profile, workspace, role } : null;
}

export async function requireWorkspaceAccess(
  ctx: DatabaseCtx,
  workspaceId: Doc<"workspaces">["_id"],
) {
  const access = await findWorkspaceAccess(ctx, workspaceId);
  if (!access) throw new Error("Workspace not found.");
  return access;
}

export async function requireSharedWorkspace(
  ctx: DatabaseCtx,
  workspaceId: Doc<"workspaces">["_id"],
) {
  const access = await requireWorkspaceAccess(ctx, workspaceId);
  if (!access.workspace.shared || access.workspace.archived) {
    throw new Error("Choose an active shared Workspace.");
  }
  return access;
}

export function requireWorkspaceManager(role: WorkspaceRole) {
  if (role === "member")
    throw new Error("Workspace management access required.");
}

export async function visibleWorkspaces(
  ctx: DatabaseCtx,
  profile: Doc<"profiles">,
) {
  const owned = await ctx.db
    .query("workspaces")
    .withIndex("by_ownerId", (q) => q.eq("ownerId", profile._id))
    .take(100);
  const memberships = profile.isAnonymous
    ? []
    : await ctx.db
        .query("workspaceMembers")
        .withIndex("by_profileId", (q) => q.eq("profileId", profile._id))
        .take(100);
  const joined = await Promise.all(
    memberships.map(async (member) => {
      const workspace = await ctx.db.get("workspaces", member.workspaceId);
      return workspace?.shared &&
        !workspace.archived &&
        workspace.ownerId !== profile._id
        ? { workspace, role: member.role }
        : null;
    }),
  );
  return [
    ...owned
      .filter(
        (workspace) =>
          !workspace.archived && (!profile.isAnonymous || !workspace.shared),
      )
      .map((workspace) => ({ workspace, role: "owner" as const })),
    ...joined.filter((entry) => entry !== null),
  ];
}

export async function requireProfile(
  ctx: DatabaseCtx,
): Promise<Doc<"profiles">> {
  const authUser = await authComponent.getAuthUser(ctx);
  if (!authUser) throw new Error("Authentication required.");

  const profile = await profileForUser(ctx, String(authUser._id));

  if (!profile) throw new Error("Life OS profile is not ready.");
  if (profile.suspended) throw new Error("This account is suspended.");
  return profile;
}

function profileForUser(ctx: DatabaseCtx, userId: string) {
  return ctx.db
    .query("profiles")
    .withIndex("by_authUserId", (q) => q.eq("authUserId", userId))
    .unique();
}

export async function currentProfile(ctx: DatabaseCtx) {
  const authUser = await authComponent.safeGetAuthUser(ctx);
  if (!authUser) return null;
  const profile = await profileForUser(ctx, String(authUser._id));
  return profile && !profile.suspended ? profile : null;
}

export async function requireAdmin(ctx: DatabaseCtx): Promise<Doc<"profiles">> {
  const profile = await requireProfile(ctx);
  if (profile.role !== "admin")
    throw new Error("Administrator access required.");
  return profile;
}

export const requireActiveProfile = requireProfile;

export async function requireWorkspaceOwner(
  ctx: DatabaseCtx,
  workspaceId: Doc<"workspaces">["_id"],
): Promise<{ profile: Doc<"profiles">; workspace: Doc<"workspaces"> }> {
  const profile = await requireProfile(ctx);
  const workspace = await ctx.db.get("workspaces", workspaceId);
  if (!workspace || workspace.ownerId !== profile._id) {
    throw new Error("Workspace not found.");
  }
  return { profile, workspace };
}

export async function requireAreaOwner(
  ctx: DatabaseCtx,
  areaId: Doc<"areas">["_id"],
): Promise<{
  profile: Doc<"profiles">;
  workspace: Doc<"workspaces">;
  area: Doc<"areas">;
}> {
  const area = await ctx.db.get("areas", areaId);
  if (!area) throw new Error("Area not found.");
  const ownership = await requireWorkspaceOwner(ctx, area.workspaceId);
  return { ...ownership, area };
}

export async function requireItemOwner(
  ctx: DatabaseCtx,
  itemId: Doc<"items">["_id"],
): Promise<{
  profile: Doc<"profiles">;
  workspace: Doc<"workspaces">;
  item: Doc<"items">;
}> {
  const item = await ctx.db.get("items", itemId);
  if (!item) throw new Error("Item not found.");
  const ownership = await requireWorkspaceOwner(ctx, item.workspaceId);
  return { ...ownership, item };
}

export async function requireAreaAccess(
  ctx: DatabaseCtx,
  areaId: Doc<"areas">["_id"],
) {
  const area = await ctx.db.get("areas", areaId);
  if (!area) throw new Error("Area not found.");
  return { ...(await requireWorkspaceAccess(ctx, area.workspaceId)), area };
}

export async function requireItemAccess(
  ctx: DatabaseCtx,
  itemId: Doc<"items">["_id"],
) {
  const item = await ctx.db.get("items", itemId);
  if (!item) throw new Error("Item not found.");
  return { ...(await requireWorkspaceAccess(ctx, item.workspaceId)), item };
}
