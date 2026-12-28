import { InstallApp } from "./InstallApp";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { LogOut, Trash2 } from "lucide-react";
import { db, message } from "./data";
import { Button } from "./shared";
import { Dialog } from "./Dialog";

export default function SettingsPage({
  user,
  logout,
}: {
  user: string;
  logout: () => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [deleting, confirm] = useState(false);
  const [removeError, warn] = useState("");
  useEffect(() => {
    db!.auth.getSession().then(({ data, error }) => {
      if (error || data.session?.user.id !== user)
        fail("Could not load your account. Sign in again.");
      else setEmail(data.session.user.email || "Email unavailable");
    });
  }, [user]);
  async function remove(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    if (form.get("confirmation") !== "DELETE") return;
    wait(true);
    warn("");
    try {
      const { data, error } = await db!.functions.invoke("delete-account", {
        body: { password: form.get("password"), confirmation: "DELETE" },
      });
      if (error || !data?.deleted) {
        const detail =
          error?.context instanceof Response
            ? await error.context.json().catch(() => null)
            : null;
        throw Error(
          detail?.error || "Could not delete the account. Contact support.",
        );
      }
      await db!.auth.signOut({ scope: "local" });
      window.location.replace("/login?deleted=1");
    } catch (e) {
      warn(message(e));
      wait(false);
    }
  }
  return (
    <div className="space-y-5">
      <section className="card space-y-4">
        <h2>Account settings</h2>
        <div>
          <h3 className="text-sm">Account email</h3>
          {email ? (
            <p>{email}</p>
          ) : (
            !error && (
              <div
                className="h-6 max-w-xs animate-pulse bg-stone-100 rounded"
                role="status"
                aria-label="Loading email"
              />
            )
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link to="/reset">Change password</Link>
          </Button>
        </div>
        <InstallApp explain />
      </section>
      {error && <p role="alert">{error}</p>}
      <section className="card space-y-4">
        <h2>Account actions</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy} onClick={logout}>
            <LogOut />
            Log out
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => {
              warn("");
              confirm(true);
            }}
          >
            <Trash2 />
            Delete account
          </Button>
        </div>
      </section>
      {deleting && (
        <Dialog
          title="Delete account?"
          busy={busy}
          close={() => confirm(false)}
        >
          <p>
            This permanently deletes your account, all your restaurants, menus
            and uploaded images. Printed QR codes will stop working. You cannot
            undo this.
          </p>
          <form onSubmit={remove}>
            <fieldset disabled={busy} className="grid gap-4 min-w-0">
              <label>
                Current password
                <input
                  required
                  name="password"
                  type="password"
                  autoComplete="current-password"
                />
              </label>
              <label>
                Type DELETE to confirm
                <input
                  required
                  name="confirmation"
                  pattern="DELETE"
                  autoComplete="off"
                />
              </label>
              {removeError && <p role="alert">{removeError}</p>}
              <div className="flex gap-2 flex-wrap">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => confirm(false)}
                >
                  Cancel
                </Button>
                <Button className="bg-red-700 hover:bg-red-800">
                  {busy ? "Deleting…" : "Permanently delete account"}
                </Button>
              </div>
            </fieldset>
          </form>
        </Dialog>
      )}
    </div>
  );
}
