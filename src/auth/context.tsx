import {
  Show,
  createContext,
  createSignal,
  onSettled,
  useContext,
  type Accessor,
  type ParentProps,
} from "solid-js";
import { api } from "../../convex/_generated/api";
import { authClient } from "./client";
import { convex } from "../convex";

interface AuthState {
  ready: Accessor<boolean>;
  error: Accessor<string | null>;
  retry: () => void;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthState>();

export function AuthProvider(props: ParentProps) {
  const [ready, setReady] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  let anonymousRequest: Promise<unknown> | null = null;
  let connection: {
    id: string;
    ready: Promise<void>;
    cancel: () => void;
  } | null = null;
  let disposed = false;

  const fetchAccessToken = async () => {
    const result = await authClient.convex.token({
      fetchOptions: { throw: false },
    });
    return result.data?.token ?? null;
  };

  const connectSession = (sessionId: string) => {
    if (connection?.id === sessionId) return connection.ready;
    connection?.cancel();
    setReady(false);
    setError(null);
    let resolveReady!: () => void;
    let rejectReady!: (reason: unknown) => void;
    const promise = new Promise<void>((resolve, reject) => {
      resolveReady = resolve;
      rejectReady = reject;
    });
    const current = {
      id: sessionId,
      ready: promise,
      cancel: () => rejectReady(new Error("The session changed.")),
    };
    connection = current;
    let bootstrapping = false;
    const fail = (reason: unknown) => {
      if (disposed || connection !== current) return;
      connection = null;
      setError(
        reason instanceof Error
          ? reason.message
          : "Life OS could not prepare your profile.",
      );
      rejectReady(reason);
    };
    convex.setAuth(fetchAccessToken, (isAuthenticated) => {
      if (disposed || connection !== current) return;
      if (!isAuthenticated) {
        setReady(false);
        fail(new Error("Life OS could not authenticate your session."));
        return;
      }
      if (bootstrapping) return;
      bootstrapping = true;
      void convex.mutation(api.profiles.bootstrap, {}).then(() => {
        if (disposed || connection !== current) return;
        setReady(true);
        resolveReady();
      }, fail);
    });
    return promise;
  };

  const refreshSession = async () => {
    const result = await authClient.getSession();
    const sessionId = result.data?.session.id;
    if (!sessionId) throw new Error("Life OS could not refresh your session.");
    await connectSession(sessionId);
  };

  const ensureAnonymousSession = () => {
    if (anonymousRequest || disposed) return;
    anonymousRequest = authClient.signIn
      .anonymous()
      .then((result) => {
        if (result.error) {
          throw new Error(
            result.error.message ?? "Anonymous access could not be created.",
          );
        }
        authClient.$store.notify("$sessionSignal");
      })
      .catch((reason: unknown) => {
        if (!disposed) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Anonymous access could not be created.",
          );
        }
      })
      .finally(() => {
        anonymousRequest = null;
      });
  };

  const retry = () => {
    setError(null);
    setReady(false);
    void refreshSession().catch(() =>
      authClient.$store.notify("$sessionSignal"),
    );
  };

  onSettled(() => {
    const unsubscribe = authClient.useSession.subscribe((snapshot) => {
      if (snapshot.isPending) return;
      const sessionId = snapshot.data?.session.id;
      if (sessionId) {
        void connectSession(sessionId).catch(() => {});
      } else {
        connection?.cancel();
        connection = null;
        setReady(false);
        convex.setAuth(async () => null);
        ensureAnonymousSession();
      }
    });

    return () => {
      disposed = true;
      connection?.cancel();
      unsubscribe();
      convex.setAuth(async () => null);
    };
  });

  const state: AuthState = { ready, error, retry, refreshSession };

  return (
    <AuthContext value={state}>
      <Show
        when={ready()}
        fallback={
          <main class="auth-bootstrap">
            <div class="auth-bootstrap-mark">L</div>
            <Show
              when={error()}
              fallback={
                <>
                  <strong>Preparing your Life OS</strong>
                  <p>Creating a private space for what matters.</p>
                </>
              }
            >
              {(message) => (
                <>
                  <strong>We couldn’t open your space</strong>
                  <p>{message()}</p>
                  <button type="button" onClick={retry}>
                    Try again
                  </button>
                </>
              )}
            </Show>
          </main>
        }
      >
        {props.children}
      </Show>
    </AuthContext>
  );
}

export function useAuthState(): AuthState {
  return useContext(AuthContext);
}
