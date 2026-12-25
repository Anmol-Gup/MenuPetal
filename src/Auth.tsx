import { useState, useEffect, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { db, message, setup } from "./data";
import { Brand, Busy, Button, useTitle } from "./shared";
export function useUser() {
  const [user, set] = useState<string | null>();
  useEffect(() => {
    if (!db) {
      set(null);
      return;
    }
    const { data } = db.auth.onAuthStateChange((_, session) =>
      set(session?.user.id ?? null),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  return user;
}
const titles = {
  login: "Welcome back",
  register: "Create your account",
  forgot: "Forgot password?",
  reset: "Set a new password",
};
export function Auth({ mode }: { mode: keyof typeof titles }) {
  useTitle(titles[mode]);
  const user = useUser(),
    go = useNavigate();
  const [note, say] = useState(""),
    [busy, wait] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!db) return;
    const f = new FormData(e.currentTarget),
      email = String(f.get("email")).trim(),
      password = String(f.get("password"));
    wait(true);
    say("");
    try {
      const { error } = await (mode === "login"
        ? db.auth.signInWithPassword({ email, password })
        : mode === "register"
          ? db.auth.signUp({
              email,
              password,
              options: {
                data: { full_name: f.get("name") },
                emailRedirectTo: location.origin + "/dashboard",
              },
            })
          : mode === "forgot"
            ? db.auth.resetPasswordForEmail(email, {
                redirectTo: location.origin + "/reset",
              })
            : db.auth.updateUser({ password }));
      if (error) throw error;
      if (mode === "reset" || mode === "login")
        go("/dashboard", { replace: true });
      else say("Check your email for a confirmation link.");
    } catch (e) {
      say(message(e));
    } finally {
      wait(false);
    }
  }
  if (user === undefined) return <Busy />;
  if (user && mode !== "reset") return <Navigate to="/dashboard" />;
  return (
    <main className="max-w-md mx-auto px-4 py-14">
      <Brand />
      <form className="card grid gap-4 mt-8" onSubmit={submit}>
        <h1>{titles[mode]}</h1>
        {mode === "register" && (
          <label>
            Full name
            <input required name="name" autoComplete="name" />
          </label>
        )}
        {mode !== "reset" && (
          <label>
            Email
            <input required type="email" name="email" autoComplete="email" />
          </label>
        )}
        {mode !== "forgot" && (
          <label>
            Password
            <input
              required
              name="password"
              type="password"
              minLength={8}
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
            />
          </label>
        )}
        <Button disabled={!db || busy}>
          {busy
            ? "Please wait…"
            : mode === "forgot"
              ? "Send reset link"
              : mode === "login"
                ? "Log in"
                : titles[mode]}
        </Button>
        <p role="status">{!db ? setup : note}</p>
        <Link
          className="underline"
          to={mode === "login" ? "/register" : "/login"}
        >
          {mode === "login" ? "Create an account" : "Back to login"}
        </Link>
        {(mode === "login" || mode === "reset") && (
          <Link to="/forgot">Request a password reset</Link>
        )}
      </form>
    </main>
  );
}
