import { Eye, EyeOff, MailCheck } from "lucide-react";
import { useState, useEffect, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { db, message, setup } from "./data";
import { Brand, Busy, Button, useTitle } from "./shared";
export function useUser(field: "id" | "email" = "id") {
  const [user, set] = useState<string | null>();
  useEffect(() => {
    if (!db) {
      set(null);
      return;
    }
    const { data } = db.auth.onAuthStateChange((_, session) =>
      set(session?.user[field] ?? null),
    );
    return () => data.subscription.unsubscribe();
  }, [field]);
  return user;
}
const titles = {
  login: "Welcome back",
  register: "Create your account",
  forgot: "Forgot password?",
  reset: "Set a new password",
};
export function Auth({ mode }: { mode: keyof typeof titles }) {
  const destination =
    mode === "login" &&
    new URLSearchParams(location.search).get("admin") === "1"
      ? "/dashboard/admin"
      : mode === "login" &&
          new URLSearchParams(location.search).get("launch") === "app"
        ? "/dashboard?launch=app"
        : "/dashboard";
  const [showPassword, setShowPassword] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState("");
  useTitle(
    (verificationEmail ? "Check your email" : titles[mode]) + " • MenuPetal",
  );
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
      const { data, error } = await (mode === "login"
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
      if (
        mode === "register" &&
        (error
          ? error.code === "user_already_exists" ||
            error.code === "email_exists" ||
            /already registered/i.test(error.message)
          : // Duplicate signups can return a user with no linked identities.
            "session" in data &&
            !data.session &&
            data.user?.identities?.length === 0)
      ) {
        say("This email is already registered. Log in or reset your password.");
        return;
      }
      if (error) {
        if (
          error.code === "over_email_send_rate_limit" ||
          /email rate limit exceeded/i.test(error.message)
        ) {
          say(
            "Email sending is temporarily limited. Check your inbox and spam folder for an earlier link, or try again later.",
          );
          return;
        }
        if (error.status === 429 || error.code === "over_request_rate_limit") {
          say("Too many requests. Please wait before trying again.");
          return;
        }
        throw error;
      }
      if (mode === "register" && !("session" in data && data.session))
        setVerificationEmail(email);
      else if (mode !== "forgot") go(destination, { replace: true });
      else
        say(
          "If an account exists for this email, check your inbox for a password reset link.",
        );
    } catch (e) {
      say(message(e));
    } finally {
      wait(false);
    }
  }
  if (user === undefined) return <Busy />;
  if (user && mode !== "reset") return <Navigate to={destination} replace />;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-4 py-6">
      <Brand />
      {mode === "login" &&
        new URLSearchParams(location.search).get("deleted") === "1" && (
          <p role="status" className="notice mt-4">
            Your account has been deleted.
          </p>
        )}
      {verificationEmail ? (
        <section className="card mt-8 grid w-full gap-4 text-center">
          <MailCheck
            aria-hidden
            size={44}
            className="mx-auto text-orange-700"
          />
          <div role="status" className="grid gap-3">
            <h1>Check your email</h1>
            <p>
              For new accounts, we send a verification link to{" "}
              <strong>{verificationEmail}</strong>.
            </p>
            <p>
              Open the link to verify your account. Check your spam folder if
              you don’t see it.
            </p>
          </div>
          <p>
            Already registered? Log in or{" "}
            <Link className="underline" to="/forgot">
              reset your password
            </Link>
            .
          </p>
          <Button asChild>
            <Link to="/login">Back to login</Link>
          </Button>
        </section>
      ) : (
        <form className="card mt-8 grid w-full gap-4" onSubmit={submit}>
          <h1 className="text-center">{titles[mode]}</h1>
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
            <div>
              <label htmlFor="password">Password</label>
              <div className="relative mt-1">
                <input
                  id="password"
                  style={{ paddingRight: 48 }}
                  required
                  name="password"
                  type={showPassword ? "text" : "password"}
                  minLength={8}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-xl text-stone-600 hover:text-orange-800 focus-visible:ring-2 focus-visible:ring-orange-700"
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                </button>
              </div>
            </div>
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
          <p className="text-center empty:hidden" role="status">
            {!db ? setup : note}
          </p>
          <Link
            className="justify-self-center underline"
            to={mode === "login" ? "/register" : "/login"}
          >
            {mode === "login" ? "Create an account" : "Back to login"}
          </Link>
          {(mode === "login" ||
            mode === "reset" ||
            (mode === "register" && note)) && (
            <Link className="justify-self-center" to="/forgot">
              Request a password reset
            </Link>
          )}
        </form>
      )}
    </main>
  );
}
