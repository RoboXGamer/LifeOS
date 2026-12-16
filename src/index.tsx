import { Errored } from "solid-js";
import { render } from "@solidjs/web";
import "./tokens.css";
import "./index.css";
import { ConvexProvider, convex } from "./convex";
import { Router } from "./router";
import { RouteErrorPage } from "./pages/Placeholder";

const root = document.getElementById("root");
render(
  () => (
    <ConvexProvider client={convex}>
      <Errored fallback={(error) => <RouteErrorPage error={error()} />}>
        <Router>{(props) => props.children}</Router>
      </Errored>
    </ConvexProvider>
  ),
  root!,
);
