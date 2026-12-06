import betterAuth from "@convex-dev/better-auth/convex.config";
import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    SITE_URL: v.optional(v.string()),
    TRUSTED_ORIGINS: v.optional(v.string()),
    LIFE_OS_AI_URL: v.optional(v.string()),
    LIFE_OS_AI_KEY: v.optional(v.string()),
    LIFE_OS_AI_MODEL: v.optional(v.string()),
  },
});

app.use(betterAuth);

export default app;
