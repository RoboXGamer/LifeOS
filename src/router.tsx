import { createRouter, defineRoutes, useNavigate } from "@solidjs/router";
import { lazy, onSettled } from "solid-js";
import App from "./App";
import { LandingPage } from "./LandingPage";
import AreaDetail from "./pages/AreaDetail";
import AreaCalendar from "./pages/AreaCalendar";
import Areas from "./pages/Areas";
import Archive from "./pages/Archive";
import Login from "./pages/Login";
import Search from "./pages/Search";
import Tags from "./pages/Tags";
import Agenda from "./pages/Agenda";
import { NotFoundPage } from "./pages/Placeholder";

const Collaboration = lazy(() => import("./pages/Collaboration"));

export type ItemPanelMode = "view" | "edit" | "create" | "archived";

export interface AppRouteSearch {
  item?: string;
  mode?: ItemPanelMode;
  parent?: string;
  area?: string;
  date?: string;
  q?: string;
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
  {
    path: "/app",
    component: App,
    children: [
      { path: "/", component: AppHome },
      { path: "/areas", component: Areas },
      { path: "/areas/:areaId", component: AreaDetail },
      { path: "/areas/:areaId/calendar", component: AreaCalendar },
      { path: "/agenda", component: Agenda },
      { path: "/today", component: Agenda },
      { path: "/upcoming", component: Agenda },
      { path: "/tags", component: Tags },
      { path: "/archive", component: Archive },
      { path: "/collaboration", component: Collaboration },
      { path: "/login", component: Login },
      { path: "/search", component: Search },
    ],
  },
  { path: "*404", component: NotFoundPage },
]);

export const Router = createRouter({ routes });
