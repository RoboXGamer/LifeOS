import { convexTest } from "convex-test";
import { afterEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import type { QueryCtx } from "../convex/_generated/server";
import schema from "../convex/schema";

// Exercise the real profile, membership, schema, and transaction logic with
// controlled identities. Better Auth's own session/JWT adapter is outside this suite.
vi.mock("../convex/auth", () => {
  const user = async (ctx: QueryCtx) => {
    const identity = await ctx.auth.getUserIdentity();
    return identity ? { _id: identity.subject } : null;
  };
  return { authComponent: { getAuthUser: user, safeGetAuthUser: user } };
});

const modules = import.meta.glob("../convex/**/*.ts");
const date = "2026-01-31";
const task = (
  workspaceId: Id<"workspaces">,
  title: string,
  dueDate: string | null = null,
) => ({
  workspaceId,
  title,
  areaId: null,
  type: "Task" as const,
  status: "Todo" as const,
  priority: null,
  dueDate,
  amount: null,
  financialState: null,
  description: null,
  parentId: null,
  tags: [],
});

async function fixture() {
  const t = convexTest(schema, modules);
  const [ownerId, memberId, outsiderId] = await t.run(async (ctx) => {
    const now = Date.now();
    return Promise.all(
      ["owner1", "member1", "outside1"].map((name) =>
        ctx.db.insert("profiles", {
          authUserId: name,
          username: name,
          normalizedUsername: name,
          isAnonymous: false,
          role: "user",
          suspended: false,
          createdAt: now,
          updatedAt: now,
        }),
      ),
    );
  });
  const owner = t.withIdentity({ subject: "owner1" });
  const member = t.withIdentity({ subject: "member1" });
  const outsider = t.withIdentity({ subject: "outside1" });
  const privateId = await owner.mutation(api.workspaces.create, {
    name: "Owner private",
  });
  const memberPrivateId = await member.mutation(api.workspaces.create, {
    name: "Member private",
  });
  const sharedId = await owner.mutation(api.workspaces.create, {
    name: "Shared",
    shared: true,
    timezone: "UTC",
  });
  const invite = async (role: "member" | "manager" = "member") => {
    await owner.mutation(api.collaboration.invite, {
      workspaceId: sharedId,
      username: "member1",
      role,
    });
    const [entry] = await member.query(api.collaboration.invitations, {});
    await expect(
      outsider.mutation(api.collaboration.answerInvitation, {
        inviteId: entry.id,
        accept: true,
      }),
    ).rejects.toThrow("Invitation not found");
    await member.mutation(api.collaboration.answerInvitation, {
      inviteId: entry.id,
      accept: true,
    });
  };
  return {
    t,
    owner,
    member,
    outsider,
    ownerId,
    memberId,
    outsiderId,
    privateId,
    memberPrivateId,
    sharedId,
    invite,
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Workspace collaboration", () => {
  test("private Item files are readable only by the owning account", async () => {
    const { owner, member, privateId, sharedId, invite } = await fixture();
    await invite();
    const itemId = await owner.mutation(
      api.items.create,
      task(privateId, "Private file"),
    );
    const attachment = {
      name: "private.txt",
      contentType: "text/plain",
      data: "YQ==",
    };
    await owner.mutation(api.team.comment, {
      itemId,
      body: "Private note",
      attachment,
      mentions: [],
    });
    const [entry] = await owner.query(api.team.comments, { itemId });
    expect(
      await owner.query(api.team.download, { commentId: entry._id }),
    ).toEqual(attachment);
    await expect(member.query(api.team.comments, { itemId })).rejects.toThrow(
      "Workspace not found",
    );
    await expect(
      member.query(api.team.download, { commentId: entry._id }),
    ).rejects.toThrow("Workspace not found");
    const [memberWorkspace] = (
      await member.query(api.workspaces.list, {})
    ).workspaces.filter((row) => row.id === sharedId);
    expect(memberWorkspace?.role).toBe("member");
  });

  test("session conversion clears old reads and retains the private Workspace", async () => {
    const t = convexTest(schema, modules);
    const anonymousId = await t.run((ctx) =>
      ctx.db.insert("profiles", {
        authUserId: "temporary",
        isAnonymous: true,
        role: "user",
        suspended: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }),
    );
    const anonymous = t.withIdentity({ subject: "temporary" });
    const permanent = t.withIdentity({ subject: "permanent" });
    const workspaceId = await anonymous.mutation(api.workspaces.create, {
      name: "Private Inbox",
    });
    await t.mutation(internal.profiles.linkAnonymousAccount, {
      anonymousAuthUserId: "temporary",
      permanentAuthUserId: "permanent",
      username: "converted1",
      email: "converted@example.com",
    });
    expect(await anonymous.query(api.profiles.current, {})).toBeNull();
    expect(await anonymous.query(api.workspaces.list, {})).toEqual({
      activeWorkspaceId: null,
      workspaces: [],
    });
    expect(await anonymous.query(api.items.list, { workspaceId })).toEqual([]);
    expect(await permanent.query(api.profiles.current, {})).toMatchObject({
      id: anonymousId,
      isAnonymous: false,
    });
    expect(
      (await permanent.query(api.workspaces.list, {})).activeWorkspaceId,
    ).toBe(workspaceId);
  });

  test("members can complete their own assignments and lose all shared access on removal", async () => {
    const {
      owner,
      member,
      outsider,
      ownerId,
      memberId,
      outsiderId,
      privateId,
      memberPrivateId,
      sharedId,
      invite,
    } = await fixture();
    await invite();
    const { workspaces, activeWorkspaceId } = await member.query(
      api.workspaces.list,
      {},
    );
    expect(activeWorkspaceId).toBe(sharedId);
    expect(workspaces.map((row) => row.id)).toEqual([
      memberPrivateId,
      sharedId,
    ]);
    const privateItem = await owner.mutation(
      api.items.create,
      task(privateId, "Private title"),
    );
    await expect(
      member.query(api.items.get, { itemId: privateItem }),
    ).rejects.toThrow("Workspace not found");
    await expect(
      owner.mutation(api.items.create, {
        ...task(sharedId, "Invalid assignment"),
        assignees: [ownerId, outsiderId],
      }),
    ).rejects.toThrow("Choose current workspace members");
    await expect(
      member.mutation(api.items.create, {
        ...task(sharedId, "Manager-only assignment"),
        assignees: [memberId],
      }),
    ).rejects.toThrow("Workspace management access required");
    expect(
      await owner.query(api.items.list, { workspaceId: sharedId }),
    ).toEqual([]);
    const itemId = await owner.mutation(api.items.create, {
      ...task(sharedId, "Pair work"),
      assignees: [ownerId, memberId],
    });
    await owner.mutation(api.collaboration.assign, {
      itemId,
      mode: "all",
      profiles: [ownerId, memberId],
    });
    await expect(
      outsider.mutation(api.items.setTaskDone, { itemId, done: true }),
    ).rejects.toThrow("Workspace not found");
    await owner.mutation(api.items.setTaskDone, { itemId, done: true });
    expect((await member.query(api.items.get, { itemId })).status).toBe(
      "In Progress",
    );
    await member.mutation(api.items.setTaskDone, { itemId, done: true });
    expect((await owner.query(api.items.get, { itemId })).status).toBe("Done");
    await member.mutation(api.collaboration.reopen, {
      itemId,
      profileId: memberId,
    });
    await owner.mutation(api.collaboration.removeMember, {
      workspaceId: sharedId,
      profileId: memberId,
    });
    expect(
      await member.query(api.collaboration.overview, { workspaceId: sharedId }),
    ).toBeNull();
    expect(
      await member.query(api.items.list, { workspaceId: sharedId }),
    ).toEqual([]);
    await expect(member.query(api.items.get, { itemId })).rejects.toThrow(
      "Workspace not found",
    );
    await expect(
      member.mutation(api.items.setTaskDone, { itemId, done: true }),
    ).rejects.toThrow("Workspace not found");
    expect(
      (await member.query(api.workspaces.list, {})).activeWorkspaceId,
    ).toBe(memberPrivateId);
    const vacancy = (
      await owner.query(api.collaboration.assignments, {
        workspaceId: sharedId,
      })
    ).find((row) => row.profileId === memberId);
    expect(vacancy?.state).toBe("vacant");
    await owner.mutation(api.collaboration.resolveVacancy, {
      assignmentId: vacancy!._id,
    });
    expect((await owner.query(api.items.get, { itemId })).status).toBe("Done");
  });

  test("Link shows allowlisted fields, Copy retains the original, and Move transfers ownership", async () => {
    const { owner, member, outsider, privateId, sharedId, invite } =
      await fixture();
    await invite();
    const itemId = await owner.mutation(api.items.create, {
      ...task(privateId, "Share title", date),
      description: "Private details",
    });
    const selection = {
      workspaceId: sharedId,
      sourceWorkspaceId: privateId,
      itemIds: [itemId],
      includeChildren: false,
      includeDescription: false,
      includeDate: false,
    };
    const preview = await owner.query(api.sharing.preview, selection);
    const args = {
      ...selection,
      includeTags: false,
      allowDuplicates: false,
      confirmed: preview.map(({ id, updatedAt }) => ({ id, updatedAt })),
    };
    await owner.mutation(api.sharing.apply, {
      ...args,
      requestId: "link",
      mode: "link",
    });
    const [link] = await member.query(api.sharing.links, {
      workspaceId: sharedId,
    });
    expect(link.title).toBe("Share title");
    expect(link).not.toHaveProperty("description");
    expect(link).not.toHaveProperty("dueDate");
    expect(link).not.toHaveProperty("sourceItemId");
    await expect(
      outsider.query(api.sharing.links, { workspaceId: sharedId }),
    ).rejects.toThrow("Workspace not found");
    await owner.mutation(api.sharing.unlink, {
      workspaceId: sharedId,
      shareId: link.id,
    });
    expect(
      await member.query(api.sharing.links, { workspaceId: sharedId }),
    ).toEqual([]);
    await owner.mutation(api.sharing.apply, {
      ...args,
      requestId: "copy",
      mode: "copy",
    });
    await owner.mutation(api.sharing.apply, {
      ...args,
      requestId: "copy",
      mode: "copy",
    });
    expect((await owner.query(api.items.get, { itemId })).workspaceId).toBe(
      privateId,
    );
    await expect(
      owner.mutation(api.sharing.apply, {
        ...args,
        requestId: "move",
        mode: "move",
      }),
    ).rejects.toThrow("potential duplicates");
    const move = {
      ...args,
      requestId: "move",
      mode: "move" as const,
      allowDuplicates: true,
      includeDescription: true,
      includeDate: true,
    };
    await owner.mutation(api.sharing.apply, move);
    await owner.mutation(api.sharing.apply, move);
    expect(
      (await member.query(api.items.list, { workspaceId: sharedId })).map(
        (row) => row.title,
      ),
    ).toEqual(["Share title", "Share title"]);
    await expect(owner.query(api.items.get, { itemId })).rejects.toThrow(
      "Item not found",
    );
  });

  test("progress and history have separate opt-ins and are revoked together", async () => {
    vi.useFakeTimers();
    const now = Date.parse("2026-01-31T12:00:00Z");
    vi.setSystemTime(now);
    const { owner, member, privateId, sharedId, invite } = await fixture();
    await invite();
    const itemId = await owner.mutation(
      api.items.create,
      task(privateId, "Do not reveal title", date),
    );
    await owner.mutation(api.items.setTaskDone, { itemId, done: true });
    await owner.mutation(api.sharing.setProgressGrant, {
      workspaceId: sharedId,
      sourceWorkspaceId: privateId,
    });
    const [stats] = await member.query(api.sharing.progress, {
      workspaceId: sharedId,
      period: "week",
      now,
    });
    expect(stats).toMatchObject({ name: "owner1", total: 1, done: 1 });
    expect(stats).not.toHaveProperty("ownSource");
    expect(
      await member.query(api.sharing.history, { workspaceId: sharedId, now }),
    ).toEqual([]);
    await owner.mutation(api.sharing.setProgressGrant, {
      workspaceId: sharedId,
      sourceWorkspaceId: privateId,
      shareHistory: true,
    });
    expect(
      (
        await member.query(api.sharing.history, { workspaceId: sharedId, now })
      )[0].days,
    ).toEqual([{ date, count: 1 }]);
    await owner.mutation(api.sharing.setProgressGrant, {
      workspaceId: sharedId,
    });
    expect(
      await member.query(api.sharing.progress, {
        workspaceId: sharedId,
        period: "all",
        now,
      }),
    ).toEqual([]);
    expect(
      await member.query(api.sharing.history, { workspaceId: sharedId, now }),
    ).toEqual([]);
  });

  test("monthly recurrence keeps its anchor and generates independent assignments exactly once", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-31T12:00:00Z"));
    const { t, owner, member, ownerId, memberId, sharedId, invite } =
      await fixture();
    await invite();
    const itemId = await owner.mutation(
      api.items.create,
      task(sharedId, "Month-end review", date),
    );
    await owner.mutation(api.collaboration.assign, {
      itemId,
      profiles: [ownerId, memberId],
      mode: "all",
    });
    await owner.mutation(api.recurrence.save, {
      itemId,
      frequency: "months",
      interval: 1,
      weekdays: [],
      mode: "calendar",
      timezone: "UTC",
      anchor: date,
    });
    await owner.mutation(api.items.setTaskDone, { itemId, done: true });
    await member.mutation(api.items.setTaskDone, { itemId, done: true });
    vi.setSystemTime(new Date("2026-02-28T12:00:00Z"));
    await t.mutation(internal.recurrence.tick, {});
    await t.mutation(internal.recurrence.tick, {});
    const [schedule] = await owner.query(api.recurrence.list, {
      workspaceId: sharedId,
    });
    expect(schedule.nextDate).toBe("2026-03-31");
    expect(schedule.occurrences.map((row) => [row.date, row.state])).toEqual([
      ["2026-02-28", "pending"],
      [date, "done"],
    ]);
    const assignments = await member.query(api.collaboration.assignments, {
      workspaceId: sharedId,
    });
    expect(
      assignments
        .filter((row) => row.itemId === schedule.currentItemId)
        .map((row) => row.state),
    ).toEqual(["pending", "pending"]);
  });

  test("one habit activity contributes once, corrections preserve history, and automation retries are idempotent", async () => {
    const { t, owner, member, sharedId, invite } = await fixture();
    await invite();
    await owner.mutation(api.progress.goal, {
      workspaceId: sharedId,
      title: "Practice",
      unit: "minutes",
      target: 30,
    });
    const args = {
      workspaceId: sharedId,
      weekFrom: "2026-01-26",
      weekTo: date,
    };
    const [goal] = (await owner.query(api.progress.view, args)).goals;
    await owner.mutation(api.progress.habit, {
      workspaceId: sharedId,
      title: "Daily practice",
      unit: "minutes",
      target: 30,
      daysPerWeek: 4,
      goalIds: [goal._id],
    });
    const [habit] = (await owner.query(api.progress.view, args)).habits;
    const ruleId = await owner.mutation(api.automations.save, {
      workspaceId: sharedId,
      name: "Goal reached",
      trigger: "goal",
      action: "reminder",
      title: "Review milestone",
      interval: 1,
    });
    await owner.mutation(api.automations.enable, {
      workspaceId: sharedId,
      ruleId,
      enabled: true,
    });
    const payload = {
      workspaceId: sharedId,
      key: "practice-log",
      habitId: habit._id,
      goalId: goal._id,
      date,
      value: 35,
    };
    const id = await member.mutation(api.progress.log, payload);
    expect(await member.mutation(api.progress.log, payload)).toBe(id);
    expect((await member.query(api.progress.view, args)).goals[0].current).toBe(
      35,
    );
    const [run] = (
      await owner.query(api.automations.list, { workspaceId: sharedId })
    ).runs;
    await t.mutation(internal.automations.execute, { runId: run._id });
    await t.mutation(internal.automations.execute, { runId: run._id });
    expect(
      (await member.query(api.items.list, { workspaceId: sharedId })).filter(
        (item) => item.title === "Review milestone",
      ),
    ).toHaveLength(1);
    await member.mutation(api.progress.correct, {
      workspaceId: sharedId,
      activityId: id,
      value: 25,
      voided: false,
    });
    expect((await owner.query(api.progress.view, args)).goals[0].current).toBe(
      25,
    );
    expect(
      await owner.query(api.progress.revisions, {
        workspaceId: sharedId,
        activityId: id,
      }),
    ).toMatchObject([{ previous: 35, current: 25 }]);
  });

  test("delayed rules recheck permission and discussion attachments stay membership-scoped", async () => {
    const { t, owner, member, outsider, memberId, sharedId, invite } =
      await fixture();
    await invite("manager");
    const ruleId = await member.mutation(api.automations.save, {
      workspaceId: sharedId,
      name: "On create",
      trigger: "created",
      action: "task",
      title: "Automation follow-up",
      interval: 1,
    });
    await member.mutation(api.automations.enable, {
      workspaceId: sharedId,
      ruleId,
      enabled: true,
    });
    const itemId = await owner.mutation(
      api.items.create,
      task(sharedId, "Discussion task"),
    );
    const attachment = {
      name: "sample.txt",
      contentType: "text/plain",
      data: "YQ==",
    };
    await member.mutation(api.team.comment, {
      itemId,
      body: "A note",
      attachment,
      mentions: [],
    });
    const [comment] = await member.query(api.team.comments, { itemId });
    expect(comment).not.toHaveProperty("attachment");
    expect(
      await member.query(api.team.download, { commentId: comment._id }),
    ).toEqual(attachment);
    await expect(
      outsider.query(api.team.download, { commentId: comment._id }),
    ).rejects.toThrow("Workspace not found");
    await owner.mutation(api.collaboration.removeMember, {
      workspaceId: sharedId,
      profileId: memberId,
    });
    await expect(
      member.query(api.team.download, { commentId: comment._id }),
    ).rejects.toThrow("Workspace not found");
    const [run] = (
      await owner.query(api.automations.list, { workspaceId: sharedId })
    ).runs;
    await t.mutation(internal.automations.execute, { runId: run._id });
    expect(
      (await owner.query(api.automations.list, { workspaceId: sharedId }))
        .runs[0].state,
    ).toBe("cancelled");
    expect(
      (await owner.query(api.items.list, { workspaceId: sharedId })).some(
        (item) => item.title === "Automation follow-up",
      ),
    ).toBe(false);
  });

  test("timed calendar entries, focus sessions, and availability stay Workspace-scoped", async () => {
    vi.useFakeTimers();
    const startsAt = Date.parse("2026-01-31T12:00:00Z");
    vi.setSystemTime(startsAt);
    const { owner, member, outsider, memberId, sharedId, invite } =
      await fixture();
    await invite();
    const event = await owner.mutation(api.items.create, {
      ...task(sharedId, "Planning"),
      type: "Event",
      status: null,
    });
    const meeting = await member.mutation(api.team.createNote, {
      workspaceId: sharedId,
      title: "Weekly review",
      body: "Check open work",
      kind: "meeting",
      date,
      scheduleMeeting: true,
      url: "https://example.com/agenda",
    });
    const notes = await owner.query(api.items.get, { itemId: meeting });
    expect(notes).toMatchObject({
      title: "Weekly review notes",
      referenceUrl: "https://example.com/agenda",
      tags: ["meeting"],
    });
    expect(
      await member.query(api.items.get, { itemId: notes.parentId! }),
    ).toMatchObject({ title: "Weekly review", type: "Event", dueDate: date });
    await member.mutation(api.collaboration.memberSettings, {
      workspaceId: sharedId,
      color: "#225599",
      availability: "free",
    });
    await owner.mutation(api.collaboration.scheduleEvent, {
      itemId: event,
      date,
      startsAt,
      endsAt: startsAt + 1800000,
      eventMemberId: memberId,
    });
    expect(await member.query(api.items.get, { itemId: event })).toMatchObject({
      dueDate: date,
      startsAt,
      eventMemberId: memberId,
    });
    await expect(
      owner.mutation(api.collaboration.scheduleEvent, {
        itemId: event,
        date: "2026-01-30",
        startsAt,
      }),
    ).rejects.toThrow("selected day");
    await owner.mutation(api.team.createSession, {
      workspaceId: sharedId,
      title: "Plan together",
      minutes: 25,
      startsAt,
      itemId: event,
      invited: [memberId],
    });
    const [session] = await member.query(api.team.sessions, {
      workspaceId: sharedId,
    });
    await expect(
      outsider.mutation(api.team.participation, {
        workspaceId: sharedId,
        sessionId: session._id,
        action: "join",
      }),
    ).rejects.toThrow("Workspace not found");
    await member.mutation(api.team.participation, {
      workspaceId: sharedId,
      sessionId: session._id,
      action: "join",
    });
    expect(
      (
        await owner.query(api.team.sessions, { workspaceId: sharedId })
      )[0].participants.find((row) => row.profileId === memberId)?.joinedAt,
    ).toBe(startsAt);
    await owner.mutation(api.team.participation, {
      workspaceId: sharedId,
      sessionId: session._id,
      action: "end",
    });
    await expect(
      member.mutation(api.team.participation, {
        workspaceId: sharedId,
        sessionId: session._id,
        action: "join",
      }),
    ).rejects.toThrow("Session is unavailable");
  });

  test("queued due reminders cancel when the deadline changes", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-31T12:00:00Z"));
    const { t, owner, sharedId } = await fixture();
    const ruleId = await owner.mutation(api.automations.save, {
      workspaceId: sharedId,
      name: "Due review",
      trigger: "due",
      action: "reminder",
      title: "Review due Task",
      interval: 1,
      tagFilters: ["urgent"],
    });
    await owner.mutation(api.automations.enable, {
      workspaceId: sharedId,
      ruleId,
      enabled: true,
    });
    const itemId = await owner.mutation(api.items.create, {
      ...task(sharedId, "Due assignment", date),
      tags: ["urgent"],
    });
    const [runId] = await t.mutation(internal.automations.collect, {});
    expect(runId).toBeDefined();
    await owner.mutation(api.collaboration.scheduleEvent, {
      itemId,
      date: "2026-02-02",
    });
    await t.mutation(internal.automations.execute, { runId });
    expect(
      (await owner.query(api.automations.list, { workspaceId: sharedId }))
        .runs[0].state,
    ).toBe("cancelled");
    expect(
      (await owner.query(api.items.list, { workspaceId: sharedId })).map(
        (item) => item.title,
      ),
    ).toEqual(["Due assignment"]);
  });

  test("101 children follow the parent on moves, archive, restore and deletion", async () => {
    const { t, owner, privateId } = await fixture();
    const areaId = await owner.mutation(api.areas.create, {
      workspaceId: privateId,
      name: "Home",
      icon: "folder",
      color: "#534bd4",
    });
    const parentId = await owner.mutation(api.items.create, {
      ...task(privateId, "Root"),
      areaId,
    });
    const children = [];
    for (let n = 0; n < 101; n++)
      children.push(
        await owner.mutation(api.items.create, {
          ...task(privateId, "Child " + n),
          parentId,
        }),
      );
    const parent = await t.run((ctx) => ctx.db.get(parentId));
    const { workspaceId, ...fields } = task(privateId, "Root");
    await owner.mutation(api.items.update, {
      itemId: parentId,
      expectedUpdatedAt: parent!.updatedAt,
      ...fields,
    });
    const active = () => owner.query(api.items.list, { workspaceId });
    expect((await active()).every((row) => row.areaId === null)).toBe(true);
    const archive = (itemId: Id<"items">, archived: boolean) =>
      owner.mutation(api.items.setArchived, { itemId, archived });
    await archive(parentId, true);
    expect(await active()).toHaveLength(0);
    await archive(children[100], false);
    expect(await active()).toHaveLength(102);
    await archive(children[0], true);
    await archive(children[1], true);
    await archive(children[0], false);
    expect(await active()).toHaveLength(101);
    await archive(parentId, true);
    expect(
      (await owner.query(api.items.removalImpact, { itemId: parentId }))
        .itemCount,
    ).toBe(102);
    await owner.mutation(api.items.remove, {
      itemId: parentId,
      confirmation: "Root",
    });
    expect(await t.run((ctx) => ctx.db.query("items").collect())).toHaveLength(
      0,
    );
  });
  test("Workspace cleanup drains more than 500 tag links without hiding a size limit", async () => {
    vi.useFakeTimers();
    const { owner, t, privateId: workspaceId } = await fixture();
    await owner.mutation(api.workspaces.create, { name: "Second" });
    const tags = Array.from({ length: 12 }, (_, i) => "tag" + i);
    for (let i = 0; i < 42; i++)
      await owner.mutation(api.items.create, {
        ...task(workspaceId, "Row " + i),
        tags,
      });
    expect(
      await t.run((ctx) => ctx.db.query("itemTags").collect()),
    ).toHaveLength(504);
    await owner.mutation(api.workspaces.setArchived, {
      workspaceId,
      archived: true,
    });
    expect(
      (await owner.query(api.workspaces.removalImpact, { workspaceId }))
        .tooLarge,
    ).toBe(false);
    await owner.mutation(api.workspaces.remove, {
      workspaceId,
      confirmation: "Owner private",
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(
      await t.run((ctx) => ctx.db.query("itemTags").collect()),
    ).toHaveLength(0);
  });
  test("personal check-ins are opt-in, private, pausable and independent of task edits", async () => {
    vi.useFakeTimers();
    const { owner, outsider, privateId: workspaceId } = await fixture();
    const areaId = await owner.mutation(api.areas.create, {
      workspaceId,
      name: "Family",
      color: "#4433cc",
      icon: "folder",
    });
    const read = async () => (await owner.query(api.areas.get, { areaId }))!;
    const original = await read();
    expect(original.checkIn).toBeUndefined();
    const params = {
      areaId,
      choice: 7 as const,
      expectedUpdatedAt: original.updatedAt,
    };
    await expect(outsider.mutation(api.areas.review, params)).rejects.toThrow();
    vi.advanceTimersByTime(10);
    await owner.mutation(api.areas.review, params);
    await expect(owner.mutation(api.areas.review, params)).rejects.toThrow(
      "Area changed",
    );
    expect((await read()).checkIn?.nextAt).toBe(Date.now() + 7 * 86400000);
    const review = async (choice: "check" | "pause" | "resume" | "off") => {
      vi.advanceTimersByTime(20);
      await owner.mutation(api.areas.review, {
        areaId,
        choice,
        expectedUpdatedAt: (await read()).updatedAt,
      });
      return (await read()).checkIn;
    };
    const checked = await review("check");
    expect(checked?.lastAt).toBe(Date.now());
    await owner.mutation(api.items.create, {
      ...task(workspaceId, "Phone"),
      areaId,
    });
    expect((await read()).checkIn).toEqual(checked);
    expect((await review("pause"))?.paused).toBe(true);
    expect((await review("resume"))?.lastAt).toBe(checked?.lastAt);
    expect(await review("off")).toBeUndefined();
  });
  test.each([false, true])(
    "existing sign-in respects guest disposition discard=%s",
    async (discard) => {
      vi.useFakeTimers();
      const { t, owner, privateId } = await fixture();
      await t.run((ctx) =>
        ctx.db.insert("profiles", {
          authUserId: "guest",
          isAnonymous: true,
          role: "user",
          suspended: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        }),
      );
      const guest = t.withIdentity({ subject: "guest" });
      const workspaceId = await guest.mutation(api.workspaces.create, {
        name: "Guest space",
      });
      const id = await guest.mutation(api.items.create, {
        ...task(workspaceId, "Guest note"),
        tags: ["blue"],
      });
      await t.mutation(internal.profiles.linkAnonymousAccount, {
        anonymousAuthUserId: "guest",
        permanentAuthUserId: "owner1",
        username: "owner1",
        email: null,
        discard,
      });
      await t.finishAllScheduledFunctions(vi.runAllTimers);
      expect(await guest.query(api.items.list, { workspaceId })).toHaveLength(
        0,
      );
      expect(await owner.query(api.items.list, { workspaceId })).toHaveLength(
        discard ? 0 : 1,
      );
      expect(Boolean(await t.run((ctx) => ctx.db.get(id)))).toBe(!discard);
      expect(await t.run((ctx) => ctx.db.get(privateId))).not.toBeNull();
    },
  );

  test("AI assistance requires authorization and sends only confirmed shared Task context", async () => {
    const { owner, outsider, sharedId } = await fixture();
    vi.stubEnv(
      "LIFE_OS_AI_URL",
      "https://provider.example/v1/chat/completions",
    );
    vi.stubEnv("LIFE_OS_AI_MODEL", "test-model");
    vi.stubEnv("LIFE_OS_AI_KEY", "test-token");
    const provider = vi.fn(async (_url: URL, _request: RequestInit) =>
      Response.json({
        choices: [{ message: { content: "Choose a test case." } }],
      }),
    );
    vi.stubGlobal("fetch", provider);
    const itemId = await owner.mutation(api.items.create, {
      ...task(sharedId, "Review"),
      description: "Omitted from request",
    });
    const request = {
      itemId,
      confirmTitle: "Review",
      description: "Only this context",
    };
    await expect(
      outsider.action(api.assistant.suggest, request),
    ).rejects.toThrow("Workspace not found");
    expect(provider).not.toHaveBeenCalled();
    expect(await owner.action(api.assistant.suggest, request)).toBe(
      "Choose a test case.",
    );
    const body = JSON.parse(String(provider.mock.calls[0][1].body));
    expect(JSON.parse(body.messages[1].content)).toEqual({
      title: "Review",
      context: "Only this context",
    });
    await expect(owner.action(api.assistant.suggest, request)).rejects.toThrow(
      "Wait 30 seconds",
    );
  });
});

test("personal lanes preserve task order, ownership and completion on removal", async () => {
  const { owner, outsider, privateId, sharedId } = await fixture();
  const createArea = (workspaceId: Id<"workspaces">) =>
    owner.mutation(api.areas.create, {
      workspaceId,
      name: "Work",
      color: "#5240ab",
      icon: "folder",
    });
  const areaId = await createArea(privateId);
  const base = ["Todo", "In Progress", "Done"].map((status) => ({
    id: status,
    name: status,
    status: status as "Todo" | "In Progress" | "Done",
  }));
  const lane = {
    id: "lane-review123",
    name: "Review",
    status: "In Progress" as const,
  };
  const setup = { areaId, revision: 0, lanes: [...base, lane] };
  await expect(
    outsider.mutation(api.areas.configureBoard, setup),
  ).rejects.toThrow();
  await expect(
    owner.mutation(api.areas.configureBoard, {
      ...setup,
      areaId: await createArea(sharedId),
    }),
  ).rejects.toThrow();
  await owner.mutation(api.areas.configureBoard, setup);
  const one = await owner.mutation(api.items.create, {
    ...task(privateId, "One"),
    areaId,
    boardLaneId: lane.id,
    status: lane.status,
  });
  const two = await owner.mutation(api.items.create, {
    ...task(privateId, "Two"),
    areaId,
  });
  const rows = () => owner.query(api.items.list, { workspaceId: privateId });
  const move = {
    areaId,
    itemId: two,
    laneId: lane.id,
    before: one,
    revision: 1,
    expectedUpdatedAt: (await rows()).find((row) => row._id === two)!.updatedAt,
  };
  await expect(
    outsider.mutation(api.items.moveOnBoard, move),
  ).rejects.toThrow();
  await owner.mutation(api.items.moveOnBoard, {
    ...move,
    swim: { by: "Priority", key: "1" },
  });
  expect((await rows()).find((r) => r._id === two)?.priority).toBe(1);
  await expect(
    outsider.query(api.items.history, { itemId: two }),
  ).rejects.toThrow();
  expect(await owner.query(api.items.history, { itemId: two })).toMatchObject([
    { title: "Two", status: "Todo", reason: "Moved to Review" },
  ]);
  await expect(owner.mutation(api.items.moveOnBoard, move)).rejects.toThrow();
  const board = async () =>
    (await owner.query(api.areas.get, { areaId }))!.board!;
  expect((await board()).order).toEqual([two, one]);
  await owner.mutation(api.items.moveOnBoard, {
    ...move,
    swim: { by: "Tag", key: "Urgent" },
    revision: 2,
    itemId: one,
    before: two,
    expectedUpdatedAt: (await rows()).find((row) => row._id === one)!.updatedAt,
  });
  expect((await rows()).find((r) => r._id === one)?.tags).toContain("urgent");
  expect((await board()).order).toEqual([one, two]);
  await owner.mutation(api.areas.configureBoard, {
    areaId,
    lanes: base,
    revision: 3,
  });
  expect(
    (await rows()).every(
      (row) => !row.boardLaneId && row.status === "In Progress",
    ),
  ).toBe(true);
});

test("Area exports and links enforce ownership, workspace isolation and acyclic blockers", async () => {
  const { owner, privateId, member, memberPrivateId, outsider } =
    await fixture();
  const areaId = await owner.mutation(api.areas.create, {
    workspaceId: privateId,
    name: "Export",
    icon: "folder",
    color: "#123456",
  });
  const first = await owner.mutation(api.items.create, {
    ...task(privateId, "One"),
    areaId,
  });
  const second = await owner.mutation(api.items.create, {
    ...task(privateId, "Two"),
    areaId,
  });
  const foreign = await member.mutation(
    api.items.create,
    task(memberPrivateId, "Private"),
  );
  const read = async (itemId: Id<"items">) =>
    (await owner.query(api.items.list, { workspaceId: privateId })).find(
      (row) => row._id === itemId,
    )!;
  const link = async (
    itemId: Id<"items">,
    target: Id<"items">,
    remove = false,
  ) =>
    owner.mutation(api.items.linkItem, {
      itemId,
      expectedUpdatedAt: (await read(itemId)).updatedAt,
      change: { kind: "blockedBy", target, remove },
    });
  await expect(
    outsider.query(api.items.exportArea, { areaId }),
  ).rejects.toThrow();
  await expect(link(first, foreign)).rejects.toThrow();
  await expect(link(first, first)).rejects.toThrow();
  await link(first, second);
  await expect(link(second, first)).rejects.toThrow("cycle");
  const data = await owner.query(api.items.exportArea, { areaId });
  expect(data.items).toHaveLength(2);
  expect(data.items.find((row) => row._id === first)?.relations).toEqual([
    { kind: "blockedBy", target: second },
  ]);
  await link(first, second, true);
  expect((await read(first)).relations).toEqual([]);
  const args = {
    itemId: first,
    expectedUpdatedAt: (await read(first)).updatedAt,
  };
  await expect(
    owner.mutation(api.items.linkItem, {
      ...args,
      change: { kind: "reference", value: "javascript:alert(1)" },
    }),
  ).rejects.toThrow();
  await expect(
    owner.mutation(api.items.linkItem, {
      ...args,
      change: { kind: "reference", value: "https://user:pass@example.org/" },
    }),
  ).rejects.toThrow();
  await owner.mutation(api.items.linkItem, {
    ...args,
    change: { kind: "reference", value: "https://example.org/resource" },
  });
  expect((await read(first)).referenceUrl).toBe("https://example.org/resource");
  await expect(
    owner.mutation(api.items.linkItem, {
      ...args,
      change: { kind: "reference", value: "" },
    }),
  ).rejects.toThrow();
});
