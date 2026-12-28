import { useReorder } from "./useReorder";
import { useState } from "react";
import { ArrowDown, ArrowUp, Layers, Plus, Trash2, Pencil } from "lucide-react";
import { db, message, type Menu, type Category } from "./data";
import { Button } from "./shared";
import { Dialog } from "./Dialog";
import { Entry } from "./Editors";

const starters = [
  "Starters",
  "Main Course",
  "Breads",
  "Rice & Biryani",
  "Beverages",
  "Desserts",
];
type Action =
  | { type: "edit"; row?: Category; suggestion?: string }
  | { type: "delete"; row: Category };
export default function Categories({
  rid,
  menu,
  reload,
  manage,
  note,
}: {
  rid: string;
  menu: Menu;
  reload: (msg?: string) => void;
  manage: () => void;
  note: string;
}) {
  const [rows, setRows] = useState(menu.categories);
  const [action, open] = useState<Action>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [status, say] = useState(note);
  const { drag, grip } = useReorder(busy, move);
  const counts = new Map<string, number>();
  for (const item of menu.items)
    counts.set(item.category_id, (counts.get(item.category_id) || 0) + 1);
  const choices = starters.filter(
    (s) => !rows.some((r) => r.name.toLowerCase() === s.toLowerCase()),
  );
  const blocked = action?.type === "delete" && counts.has(action.row.id);
  function dialog(next?: Action) {
    fail("");
    say("");
    open(next);
  }
  async function save(operation: () => Promise<void>) {
    if (busy) return;
    wait(true);
    fail("");
    say("");
    try {
      await operation();
    } catch (e) {
      fail(
        (e as { code?: string })?.code === "23503"
          ? "This category contains dishes. Move or remove them in Menu Management first."
          : message(e),
      );
    } finally {
      wait(false);
    }
  }
  function change(row: Category, remove = false) {
    if (remove && counts.has(row.id)) return;
    void save(async () => {
      const table = db!.from("categories");
      const { error } = await (
        remove ? table.delete() : table.update({ active: !row.active })
      )
        .eq("restaurant_id", rid)
        .eq("id", row.id)
        .select("id")
        .single();
      if (error) throw error;
      if (remove) {
        reload("Category deleted.");
        return;
      }
      setRows(
        rows.map((c) => (c.id === row.id ? { ...c, active: !c.active } : c)),
      );
      say(row.name + (row.active ? " hidden." : " enabled."));
    });
  }
  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= rows.length) return;
    const next = [...rows];
    next.splice(to, 0, ...next.splice(from, 1));
    void save(async () => {
      const { error } = await db!.rpc("reorder_categories", {
        restaurant: rid,
        ordered_ids: next.map((c) => c.id),
      });
      if (error?.code === "PGRST202")
        throw Error(
          "Category ordering is unavailable. Your order hasn’t changed. Please contact support.",
        );
      if (error) throw error;
      setRows(next.map((c, i) => ({ ...c, sort_order: i + 1 })));
      say(rows[from].name + " moved to position " + (to + 1) + ".");
    });
  }
  const add = (
    <Button onClick={() => dialog({ type: "edit" })}>
      <Plus />
      Add Category
    </Button>
  );
  return (
    <div className="space-y-4">
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        {rows.length ? (
          <div className="flex items-center flex-wrap justify-between gap-3">
            <p className="text-sm">
              Drag the grip or use the arrows to change your menu order.
            </p>
            {add}
          </div>
        ) : (
          <div className="card grid justify-items-center text-center gap-4">
            <Layers
              size={58}
              className="rounded-2xl bg-orange-50 p-3 text-orange-700"
            />
            <h2>Organize your menu</h2>
            <p className="max-w-sm">
              Group dishes into sections your guests can browse. Choose your own
              name or start with a suggestion below.
            </p>
            {add}
          </div>
        )}
        {choices.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-stone-600">Suggestions</span>
            {choices.map((s) => (
              <Button
                key={s}
                className="px-3 py-2 text-sm"
                variant="outline"
                onClick={() => dialog({ type: "edit", suggestion: s })}
              >
                + {s}
              </Button>
            ))}
          </div>
        )}
        <p role="status" className="text-sm empty:hidden">
          {busy ? "Saving…" : status}
        </p>
        {!action && error && (
          <div role="alert">
            {error}{" "}
            <Button variant="outline" onClick={() => reload()}>
              Refresh
            </Button>
          </div>
        )}
        <ol className="space-y-3">
          {rows.map((c, i) => {
            const count = counts.get(c.id) || 0;
            return (
              <li
                key={c.id}
                data-position={i}
                className={
                  "card flex flex-wrap gap-3 items-center " +
                  (drag?.to === i ? "outline-2 outline-orange-600 " : "") +
                  (drag?.from === i ? "opacity-60" : "")
                }
              >
                <div className="flex items-center gap-2 min-w-0 flex-1 basis-52">
                  {grip(i)}
                  <div>
                    <h3>{c.name}</h3>
                    <small>
                      {count} {count === 1 ? "dish" : "dishes"}
                    </small>
                    {c.description && (
                      <p className="text-sm">{c.description}</p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1 items-center">
                  <Button
                    variant="ghost"
                    className="p-2.5"
                    disabled={i === 0}
                    aria-label={"Move " + c.name + " up"}
                    onClick={() => move(i, i - 1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    variant="ghost"
                    className="p-2.5"
                    disabled={i === rows.length - 1}
                    aria-label={"Move " + c.name + " down"}
                    onClick={() => move(i, i + 1)}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    variant="ghost"
                    role="switch"
                    aria-checked={c.active}
                    aria-label={"Show " + c.name + " on public menu"}
                    className="p-2.5"
                    onClick={() => change(c)}
                  >
                    <span
                      className={
                        "rounded-full w-8 p-0.5 " +
                        (c.active ? "bg-orange-700" : "bg-stone-400")
                      }
                    >
                      <span
                        className={
                          "block size-3.5 bg-white rounded-full " +
                          (c.active ? "ml-auto" : "")
                        }
                      />
                    </span>
                    {c.active ? "Visible" : "Hidden"}
                  </Button>
                  <Button
                    variant="outline"
                    className="p-2.5"
                    aria-label={"Edit " + c.name}
                    onClick={() => dialog({ type: "edit", row: c })}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="danger"
                    className="p-2.5"
                    aria-label={"Delete " + c.name}
                    onClick={() => dialog({ type: "delete", row: c })}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      </fieldset>
      {action?.type === "edit" && (
        <Dialog
          title={action.row ? "Edit category" : "Add Category"}
          close={() => dialog()}
        >
          <Entry
            rid={rid}
            dish={false}
            suggestion={action.suggestion}
            categories={rows}
            row={action.row}
            cancel={() => dialog()}
            done={() =>
              reload(action.row ? "Category updated." : "Category added.")
            }
          />
        </Dialog>
      )}
      {action?.type === "delete" && (
        <Dialog
          busy={busy}
          title={blocked ? "Move the dishes first" : "Delete category?"}
          close={() => dialog()}
        >
          <p>
            {blocked ? (
              <>
                Move or remove the dishes in <strong>{action.row.name}</strong>{" "}
                before deleting this category. Hidden and sold-out dishes count
                too.
              </>
            ) : (
              <>
                Permanently delete <strong>{action.row.name}</strong>? You can’t
                undo this.
              </>
            )}
          </p>
          {error && <p role="alert">{error}</p>}
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" disabled={busy} onClick={() => dialog()}>
              Cancel
            </Button>
            {blocked ? (
              <Button onClick={manage}>Menu Management</Button>
            ) : (
              <Button
                disabled={busy}
                className="bg-red-700 hover:bg-red-800"
                onClick={() => change(action.row, true)}
              >
                {busy ? "Deleting…" : "Delete category"}
              </Button>
            )}
          </div>
        </Dialog>
      )}
    </div>
  );
}
