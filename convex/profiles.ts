import { components, internal } from "./_generated/api";
import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { authComponent } from "./auth";
import { currentProfile, requireProfile, visibleWorkspaces } from "./lib/auth";
import { cleanUsername, defaultTags } from "./lib/validation";

export const linkAnonymousAccount = internalMutation({
  args: {
    anonymousAuthUserId: v.string(),
    discard: v.optional(v.boolean()),
    permanentAuthUserId: v.string(),
    username: v.union(v.string(), v.null()),
    email: v.union(v.string(), v.null()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const anonymousProfile = await ctx.db
      .query("profiles")
      .withIndex("by_authUserId", (q) =>
        q.eq("authUserId", args.anonymousAuthUserId),
      )
      .unique();
    if (
      !anonymousProfile ||
      !anonymousProfile.isAnonymous ||
      args.anonymousAuthUserId === args.permanentAuthUserId
    )
      return null;

    const permanentProfile = await ctx.db
      .query("profiles")
      .withIndex("by_authUserId", (q) =>
        q.eq("authUserId", args.permanentAuthUserId),
      )
      .unique();
    const now = Date.now();
    const username = args.username ? cleanUsername(args.username) : undefined;
    const email = args.email?.trim().toLowerCase() || undefined;

    if (permanentProfile?.suspended) throw Error("This account is suspended.");
    if (args.discard) {
      // Only the authenticated guest's personal data, after successful sign-in.
      const owned = await ctx.db
        .query("workspaces")
        .withIndex("by_ownerId", (q) => q.eq("ownerId", anonymousProfile._id))
        .collect();
      if (owned.some((w) => w.shared))
        throw Error("Shared Workspaces must be kept.");
      for (const workspace of owned) {
        await ctx.db.delete("workspaces", workspace._id);
        await ctx.scheduler.runAfter(0, internal.maintenance.deletedWorkspace, {
          workspaceId: workspace._id,
          stage: 0,
        });
      }
      await ctx.db.delete("profiles", anonymousProfile._id);
      return null;
    }
    if (!permanentProfile) {
      await ctx.db.patch("profiles", anonymousProfile._id, {
        authUserId: args.permanentAuthUserId,
        username,
        normalizedUsername: username,
        email,
        isAnonymous: false,
        updatedAt: now,
      });
      return null;
    }

    const anonymousWorkspaces = await ctx.db
      .query("workspaces")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", anonymousProfile._id))
      .take(100);
    const permanentWorkspaceCount = await ctx.db
      .query("workspaces")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", permanentProfile._id))
      .take(101);
    if (permanentWorkspaceCount.length + anonymousWorkspaces.length > 100) {
      throw new Error(
        "These accounts have too many Workspaces to combine safely.",
      );
    }
    for (const workspace of anonymousWorkspaces) {
      await ctx.db.patch("workspaces", workspace._id, {
        ownerId: permanentProfile._id,
        updatedAt: now,
      });
    }
    await ctx.db.delete("profiles", anonymousProfile._id);
    return null;
  },
});

export const bootstrap = mutation({
  args: {},
  returns: v.object({
    profile: v.object({
      id: v.id("profiles"),
      username: v.union(v.string(), v.null()),
      email: v.union(v.string(), v.null()),
      isAnonymous: v.boolean(),
      role: v.union(v.literal("user"), v.literal("admin")),
    }),
    activeWorkspaceId: v.union(v.id("workspaces"), v.null()),
  }),
  handler: async (ctx) => {
    const authUser = await authComponent.getAuthUser(ctx);
    if (!authUser) throw new Error("Authentication required.");

    const authUserId = String(authUser._id);
    const authFields = authUser as typeof authUser & {
      username?: string | null;
      isAnonymous?: boolean | null;
    };
    const normalizedUsername = authFields.username?.trim().toLowerCase();
    const email = authUser.email?.trim().toLowerCase();
    const now = Date.now();

    let profile = await ctx.db
      .query("profiles")
      .withIndex("by_authUserId", (q) => q.eq("authUserId", authUserId))
      .unique();

    if (profile?.suspended) throw new Error("This account is suspended.");
    if (!profile) {
      const profileId = await ctx.db.insert("profiles", {
        authUserId,
        username: normalizedUsername || undefined,
        normalizedUsername: normalizedUsername || undefined,
        email: email || undefined,
        isAnonymous: authFields.isAnonymous === true,
        role: "user",
        suspended: false,
        createdAt: now,
        updatedAt: now,
      });
      profile = (await ctx.db.get("profiles", profileId))!;
    } else {
      const patch = {
        username: normalizedUsername || profile.username,
        normalizedUsername: normalizedUsername || profile.normalizedUsername,
        email: email || profile.email,
        isAnonymous: authFields.isAnonymous === true,
        updatedAt: now,
      };
      await ctx.db.patch("profiles", profile._id, patch);
      profile = { ...profile, ...patch };
    }
    if (!profile) throw new Error("Life OS profile could not be created.");
    const profileId = profile._id;

    const workspaces = await ctx.db
      .query("workspaces")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", profileId))
      .take(100);

    if (
      !workspaces.some((workspace) => !workspace.shared && !workspace.archived)
    ) {
      const workspaceId = await ctx.db.insert("workspaces", {
        ownerId: profile._id,
        name: "My Life",
        archived: false,
        createdAt: now,
        updatedAt: now,
      });
      for (const name of defaultTags) {
        await ctx.db.insert("tags", {
          workspaceId,
          name,
          normalizedName: name,
          createdAt: now,
        });
      }
      await ctx.db.patch("profiles", profile._id, {
        activeWorkspaceId: workspaceId,
        updatedAt: now,
      });
      profile = { ...profile, activeWorkspaceId: workspaceId, updatedAt: now };
    }

    const available = await visibleWorkspaces(ctx, profile);
    const activeWorkspace = (
      available.find(
        ({ workspace }) => workspace._id === profile.activeWorkspaceId,
      ) ?? available[0]
    )?.workspace;

    if (activeWorkspace && activeWorkspace._id !== profile.activeWorkspaceId) {
      await ctx.db.patch("profiles", profile._id, {
        activeWorkspaceId: activeWorkspace._id,
        updatedAt: now,
      });
    }

    return {
      profile: {
        id: profile._id,
        username: profile.username ?? null,
        email: profile.email ?? null,
        isAnonymous: profile.isAnonymous,
        role: profile.role,
      },
      activeWorkspaceId: activeWorkspace?._id ?? null,
    };
  },
});

export const current = query({
  args: {},
  returns: v.union(
    v.object({
      id: v.id("profiles"),
      username: v.union(v.string(), v.null()),
      email: v.union(v.string(), v.null()),
      isAnonymous: v.boolean(),
      role: v.union(v.literal("user"), v.literal("admin")),
      activeWorkspaceId: v.union(v.id("workspaces"), v.null()),
      usernameChangedAt: v.union(v.number(), v.null()),
    }),
    v.null(),
  ),
  handler: async (ctx) => {
    const profile = await currentProfile(ctx);
    if (!profile) return null;
    return {
      id: profile._id,
      username: profile.username ?? null,
      email: profile.email ?? null,
      isAnonymous: profile.isAnonymous,
      role: profile.role,
      activeWorkspaceId: profile.activeWorkspaceId ?? null,
      usernameChangedAt: profile.usernameChangedAt ?? null,
    };
  },
});

export const changeUsername = mutation({
  args: { username: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx);
    if (profile.isAnonymous)
      throw Error("Create an account before changing username.");
    const username = cleanUsername(args.username);
    if (profile.normalizedUsername === username) return null;
    const now = Date.now();
    const cooldown = 7 * 24 * 60 * 60 * 1000;
    if (
      profile.usernameChangedAt &&
      now - profile.usernameChangedAt < cooldown
    ) {
      const availableAt = new Date(
        profile.usernameChangedAt + cooldown,
      ).toISOString();
      throw new Error(`Username can be changed again after ${availableAt}.`);
    }
    const existing = await ctx.db
      .query("profiles")
      .withIndex("by_normalizedUsername", (q) =>
        q.eq("normalizedUsername", username),
      )
      .unique();
    if (existing && existing._id !== profile._id) {
      throw new Error("That username is already taken.");
    }
    const taken = await ctx.runQuery(components.betterAuth.adapter.findOne, {
      model: "user",
      where: [{ field: "username", value: username }],
    });
    if (taken && String(taken._id) !== profile.authUserId)
      throw Error("That username is already taken.");
    const updatedUser = await ctx.runMutation(
      components.betterAuth.adapter.updateOne,
      {
        input: {
          model: "user",
          where: [{ field: "_id", value: profile.authUserId }],
          update: {
            username,
            displayUsername: username,
            name: username,
            updatedAt: now,
          },
        },
      },
    );
    if (!updatedUser) throw new Error("Could not update the sign-in account.");
    await ctx.db.patch("profiles", profile._id, {
      username,
      normalizedUsername: username,
      usernameChangedAt: now,
      updatedAt: now,
    });
    return null;
  },
});
