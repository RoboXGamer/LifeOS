import { createSignal, Show } from "solid-js";
import { useLocation, useNavigate } from "@solidjs/router";
import { api } from "../../convex/_generated/api";
import { authClient } from "../auth/client";
import { useAuthState } from "../auth/context";
import { createConnectionState, createMutation, createQuery, toError } from "../convex";
import { Button, Notice } from "../components/ui";
import "./Login.css";

export default function Login() {
  const connection = createConnectionState();
  const navigate = useNavigate();
  const location = useLocation();
  const fromWorkspaces = () => location.query.from === "workspaces";
  const auth = useAuthState();
  const profile = createQuery(api.profiles.current, {}, {});
  const [mode, setMode] = createSignal<"signup" | "signin">(
    location.query.mode === "signin" ? "signin" : "signup",
  );
  const [guest, setGuest] = createSignal("");
  const changeName = createMutation(api.profiles.changeUsername);
  const [notice, setNotice] = createSignal("");
  const [identifier, setIdentifier] = createSignal("");
  const [email, setEmail] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (busy()) return;
    setBusy(true);
    setError(null);
    try {
      if (mode() === "signup") {
        const username = identifier().trim().toLowerCase();
        if (!/^[a-z0-9][a-z0-9_]{2,29}$/.test(username)) {
          throw new Error(
            "Username must be 3–30 lowercase letters, numbers, or _.",
          );
        }
        const result = await authClient.signUp.email({
          name: username,
          username,
          displayUsername: username,
          email: email().trim().toLowerCase(),
          password: password(),
        });
        if (result.error) {
          throw new Error(result.error.message ?? "Account creation failed.");
        }
      } else {
        if (!guest())
          throw Error("Choose what to do with your guest Workspaces.");
        if (
          guest() === "discard" &&
          !confirm(
            "Permanently delete all guest Workspaces and their Items after successful sign-in? This cannot be undone.",
          )
        )
          return;
        const fetchOptions = {
          query: {
            guest: guest() === "discard" ? "discard-confirmed" : "import",
          },
        };
        const login = identifier().trim().toLowerCase();
        const result = login.includes("@")
          ? await authClient.signIn.email({
              fetchOptions,
              email: login,
              password: password(),
            })
          : await authClient.signIn.username({
              fetchOptions,
              username: login,
              password: password(),
            });
        if (result.error) {
          throw new Error(result.error.message ?? "Sign in failed.");
        }
      }
      await auth.refreshSession();
      void navigate(
        fromWorkspaces()
          ? "/app/collaboration?section=workspaces"
          : "/app/areas",
        { replace: true },
      );
    } catch (reason) {
      setError(toError(reason).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section class="login-page">
      <Show
        when={profile()?.isAnonymous}
        fallback={
          <div class="login-card login-complete">
            <span>Account</span>
            <h1>You’re signed in</h1>
            <p>
              Your Life OS belongs to @{profile()?.username ?? "your account"}.
            </p>
            <Show when={error()}>
              {(e) => <Notice tone="error">{e()}</Notice>}
            </Show>
            <Show when={notice()}>
              <p role="status">{notice()}</p>
            </Show>
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                setError(null);
                setNotice("");
                const username = String(
                  new FormData(event.currentTarget).get("username"),
                )
                  .trim()
                  .toLowerCase();
                try {
                  await changeName({ username });
                  setNotice(
                    "Username saved. Use it the next time you sign in.",
                  );
                } catch (e) {
                  setError(toError(e).message);
                }
              }}
            >
              <label>
                <span>Username · change once every 7 days</span>
                <input
                  required
                  name="username"
                  autocomplete="username"
                  minlength="3"
                  maxlength="30"
                  value={profile()?.username ?? ""}
                />
              </label>
              <button disabled={changeName.pending()} type="submit">
                Save username
              </button>
            </form>
            <Button
              type="button"
              variant="secondary"
              disabled={busy()}
              onClick={async () => {
                setBusy(true);
                try {
                  const result = await authClient.signOut();
                  if (result.error)
                    throw Error(result.error.message ?? "Could not sign out.");
                  window.location.replace("/");
                } catch (e) {
                  setError(toError(e).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Sign out
            </Button>
            <a
              href={
                fromWorkspaces()
                  ? "/app/collaboration?section=workspaces"
                  : "/app/areas"
              }
            >
              {fromWorkspaces() ? "Return to workspaces" : "Return to Areas"}
            </a>
          </div>
        }
      >
        <div class="login-card">
          <span>Life OS account</span>
          <h1>{mode() === "signup" ? "Keep your Life OS" : "Welcome back"}</h1>
          <p>
            {mode() === "signup"
              ? "Create an account and keep this profile, its Workspaces, and all your Items."
              : "Sign in with your username or email. Choose what happens to your guest data."}
          </p>

          <div class="login-tabs">
            <button
              type="button"
              class={{ active: mode() === "signup" }}
              onClick={() => {
                setMode("signup");
                setError(null);
              }}
            >
              Create account
            </button>
            <button
              type="button"
              class={{ active: mode() === "signin" }}
              onClick={() => {
                setMode("signin");
                setError(null);
              }}
            >
              Sign in
            </button>
          </div>

          <Show
            when={
              connection().hasEverConnected &&
              !connection().isWebSocketConnected
            }
          >
            <Notice tone="warning">
              Reconnecting. Keep this page open and retry when connected.
            </Notice>
          </Show>
          <Show when={error()}>
            {(message) => <Notice tone="error">{message()}</Notice>}
          </Show>

          <form onSubmit={submit}>
            <label>
              <span>
                {mode() === "signup" ? "Username" : "Username or email"}
              </span>
              <input
                value={identifier()}
                autocomplete="username"
                autofocus
                required
                onInput={(event) => setIdentifier(event.currentTarget.value)}
              />
            </label>
            <Show when={mode() === "signup"}>
              <label>
                <span>Email</span>
                <input
                  type="email"
                  value={email()}
                  autocomplete="email"
                  required
                  onInput={(event) => setEmail(event.currentTarget.value)}
                />
              </label>
            </Show>
            <label>
              <span>Password</span>
              <input
                type="password"
                value={password()}
                minlength="8"
                autocomplete={
                  mode() === "signup" ? "new-password" : "current-password"
                }
                required
                onInput={(event) => setPassword(event.currentTarget.value)}
              />
            </label>
            <Show when={mode() === "signin"}>
              <label>
                <span>Guest Workspaces</span>
                <select
                  required
                  value={guest()}
                  onChange={(event) => setGuest(event.currentTarget.value)}
                >
                  <option value="">Choose what to keep</option>
                  <option value="import">Import as separate Workspaces</option>
                  <option value="discard">
                    Delete guest data after sign-in
                  </option>
                </select>
              </label>
            </Show>
            <button type="submit" disabled={busy()}>
              {busy()
                ? "Please wait…"
                : mode() === "signup"
                  ? "Create account"
                  : "Sign in and continue"}
            </button>
          </form>
        </div>
      </Show>
    </section>
  );
}
