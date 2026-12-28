import { createRouter, defineRoutes, useNavigate } from "@solidjs/router";
import { lazy, onSettled } from "solid-js";
import App from "./App";
import { LandingPage } from "./LandingPage";
import AreaDetail from "./pages/AreaDetail";
import Areas from "./pages/Areas";
import Archive from "./pages/Archive";
import Login from "./pages/Login";
import Tags from "./pages/Tags";
import Agenda from "./pages/Agenda";
import { NotFoundPage } from "./pages/Placeholder";

const Collaboration = lazy(() => import("./pages/Collaboration"));

export type ItemPanelMode = "view" | "edit" | "create" | "archived";

export interface AppRouteSearch {
  tag?: string;
  item?: string;
  mode?: ItemPanelMode;
  parent?: string;
  area?: string;
  date?: string;
  q?: string;
  view?: string;
  day?: string;
  period?: string;
  task?: string;
  discussion?: string;
  section?: string;
  type?: "Event";
}

function AppHome() {
  const navigate = useNavigate();
  onSettled(() => navigate("/app/areas", { replace: true }));
  return null;
}

const routes = defineRoutes([
  { path: "/", component: LandingPage },
  ...(import.meta.env.DEV
    ? [{ path: "/dev/components", component: lazy(() => import("./dev/ComponentGallery")) }]
    : []),
  {
    path: "/app",
    component: App,
    children: [
      { path: "/", component: AppHome },
      { path: "/areas", component: Areas },
      // Retired local bookmarks return to Areas without adding history entries.
      { path: "/settings", component: AppHome },
      { path: "/overview", component: AppHome },
      { path: "/search", component: AppHome },
      { path: "/areas/:areaId", component: AreaDetail },
      { path: "/areas/:areaId/calendar", component: AreaDetail },
      { path: "/agenda", component: Agenda },
      { path: "/tags", component: Tags },
      { path: "/archive", component: Archive },
      { path: "/collaboration", component: Collaboration },
      { path: "/login", component: Login },
    ],
  },
  { path: "*404", component: NotFoundPage },
]);

export const Router = createRouter({ routes });
