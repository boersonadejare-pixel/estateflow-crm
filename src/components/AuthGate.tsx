import { FormEvent, ReactNode, useCallback, useEffect, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { createRemote, loadMe, Remote } from "../data/remote";
import { linkError, linkType } from "../lib/supabase";
import { StoreProvider } from "../store/store";
import { Data, Me } from "../types";
import { PageSkeleton } from "./ui";
import { useWorkspace } from "../lib/workspace";

const Screen = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => (
  <div className="auth">
    <div className="card auth-card">
      <b className="auth-brand">EstateFlow <small>CRM</small></b>
      <h1>{title}</h1><p>{text}</p>
      {children}
    </div>
  </div>
);

export function AuthGate({ db, children }: { db: SupabaseClient; children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [needsPassword, setNeedsPassword] = useState(linkType === "invite" || linkType === "recovery");
  const [loaded, setLoaded] = useState<{ me: Me; data: Data; remote: Remote } | null>(null);
  const [problem, setProblem] = useState<"" | "unlinked" | "offline">("");
  const [attempt, setAttempt] = useState(0);
  const userId = session?.user.id;

  useEffect(() => {
    db.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = db.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") setNeedsPassword(true);
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, [db]);

  useEffect(() => {
    setLoaded(null);
    setProblem("");
    if (!userId) return;
    let stale = false;
    (async () => {
      try {
        const me = await loadMe(db, userId);
        if (stale) return;
        if (!me) return setProblem("unlinked");
        const remote = createRemote(db, me);
        const data = await remote.load();
        if (!stale) setLoaded({ me, data, remote });
      } catch { if (!stale) setProblem("offline"); }
    })();
    return () => { stale = true; };
  }, [db, userId, attempt]);

  const signOut = useCallback(() => { window.location.hash = ""; void db.auth.signOut(); }, [db]);

  if (session === undefined) return <div className="auth"><PageSkeleton /></div>;
  if (!session) return <SignIn db={db} />;
  if (needsPassword) return <SetPassword db={db} done={() => setNeedsPassword(false)} />;
  if (problem === "unlinked") return <Screen title="No agency access" text="This account isn't linked to an active team member. Ask your administrator to invite you."><button type="button" className="btn btn-secondary" onClick={signOut}>Sign out</button></Screen>;
  if (problem === "offline") return <Screen title="Couldn't load your data" text="Check your connection and try again."><button type="button" className="btn btn-primary" onClick={() => setAttempt((n) => n + 1)}>Try again</button><button type="button" className="btn btn-ghost" onClick={signOut}>Sign out</button></Screen>;
  if (!loaded) return <div className="auth"><PageSkeleton /></div>;
  return <StoreProvider key={loaded.me.id} me={loaded.me} initial={loaded.data} remote={loaded.remote} onSignOut={signOut}>{children}</StoreProvider>;
}

function SignIn({ db }: { db: SupabaseClient }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(linkError ?? "");
  const { openDemo } = useWorkspace();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    const { error } = await db.auth.signInWithPassword({ email: email.trim(), password });
    if (error) setMessage(error.message);
    setBusy(false);
  };
  const forgot = async () => {
    if (!email.trim()) return setMessage("Enter your email first, then choose Forgot password.");
    const { error } = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
    setMessage(error ? error.message : "If that address has an account, a reset link is on its way.");
  };

  return (
    <Screen title="Sign in" text="Use the email your administrator invited.">
      <form onSubmit={submit} className="auth-form">
        <div className="field"><label htmlFor="email">Email</label><input id="email" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="field"><label htmlFor="password">Password</label><input id="password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        {message && <p role="alert" className="auth-message">{message}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        <button type="button" className="link" onClick={forgot}>Forgot password?</button>
      </form>
      <div className="auth-demo">
        <button type="button" className="btn btn-secondary" onClick={openDemo}>Explore the demo workspace</button>
        <small>Sample records only. No account needed.</small>
      </div>
    </Screen>
  );
}

function SetPassword({ db, done }: { db: SupabaseClient; done: () => void }) {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setMessage("Use at least 8 characters.");
    const { error } = await db.auth.updateUser({ password });
    if (error) return setMessage(error.message);
    done();
  };
  return (
    <Screen title="Choose a password" text="You'll use it with your email to sign in.">
      <form onSubmit={submit} className="auth-form">
        <div className="field"><label htmlFor="new-password">New password</label><input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        {message && <p role="alert" className="auth-message">{message}</p>}
        <button type="submit" className="btn btn-primary">Save password</button>
      </form>
    </Screen>
  );
}
