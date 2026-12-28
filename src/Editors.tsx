import { ArrowLeft } from "lucide-react";
import { useState, type FormEvent } from "react";
import { db, message, upload, diets, type Category, type Dish } from "./data";
import { DishStatus, statusFields } from "./DishStatus";
import { ImageField, type Asset } from "./ImageField";
import { Button } from "./shared";

function value(f: FormData, key: string) {
  return String(f.get(key) ?? "").trim() || null;
}
function Editor({
  children,
  checking,
  compact,
  onSave,
  cancel,
}: {
  children: React.ReactNode;
  checking: boolean;
  compact?: boolean;
  onSave: (f: FormData) => Promise<void>;
  cancel?: () => void;
}) {
  const [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (checking || busy) return;
    wait(true);
    fail("");
    try {
      await onSave(new FormData(e.currentTarget));
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <form className={compact ? "" : "card"} onSubmit={submit}>
      <fieldset disabled={busy} className="grid gap-4 min-w-0">
        {children}
        <p role="alert">{error}</p>
        <div className="flex gap-2">
          <Button disabled={checking}>
            {busy ? "Saving…" : "Save changes"}
          </Button>
          {cancel && (
            <Button type="button" variant="outline" onClick={cancel}>
              Cancel
            </Button>
          )}
        </div>
      </fieldset>
    </form>
  );
}
export function Entry({
  rid,
  categories,
  items = [],
  dish,
  suggestion,
  row,
  done,
  cancel,
}: {
  rid: string;
  categories: Category[];
  items?: Dish[];
  dish: boolean;
  suggestion?: string;
  row?: Dish | Category;
  done: () => void;
  cancel: () => void;
}) {
  const item = row && "dish_name" in row ? row : undefined;
  const [photo, setPhoto] = useState<Asset>(item?.image_url || null);
  const [checks, check] = useState(0);
  async function save(f: FormData) {
    const name = value(f, "name");
    if (!name) throw Error("Enter a name.");
    if (
      !dish &&
      categories.some(
        (c) =>
          c.id !== row?.id &&
          c.name.trim().toLowerCase() === name.toLowerCase(),
      )
    )
      throw Error("This category name is already in use.");
    const category = value(f, "category_id");
    const common = { restaurant_id: rid, description: value(f, "description") };
    const fields = dish
      ? {
          ...common,
          dish_name: name,
          category_id: category,
          price: value(f, "price"),
          diet_label: value(f, "diet_label"),
          ...statusFields(String(f.get("status")), item),
          ...(item?.category_id === category
            ? {}
            : {
                sort_order:
                  items.reduce(
                    (last, i) =>
                      i.category_id === category
                        ? Math.max(last, i.sort_order)
                        : last,
                    0,
                  ) + 1,
              }),
          image_url: photo instanceof File ? await upload(rid, photo) : photo,
        }
      : {
          ...common,
          name,
          active: f.has("active"),
          sort_order:
            row?.sort_order ?? (categories.at(-1)?.sort_order ?? 0) + 1,
        };
    const table = db!.from(dish ? "menu_items" : "categories");
    const { error } = await (
      row
        ? table.update(fields).eq("id", row.id).eq("restaurant_id", rid)
        : table.insert(fields)
    )
      .select("id")
      .single();
    if (error)
      throw error.code === "23505" ? Error("Choose a different name.") : error;
    done();
  }
  return (
    <Editor checking={checks > 0} compact={!dish} onSave={save} cancel={cancel}>
      {dish && cancel && (
        <Button
          type="button"
          variant="ghost"
          className="justify-self-start min-h-11 px-2 text-orange-800"
          onClick={cancel}
        >
          <ArrowLeft aria-hidden />
          Back to dishes
        </Button>
      )}
      <label>
        {dish ? "Dish" : "Category"} name
        <input
          required
          pattern=".*\S.*"
          name="name"
          maxLength={80}
          defaultValue={
            row ? ("name" in row ? row.name : row.dish_name) : suggestion
          }
        />
      </label>
      <label>
        Description
        <textarea name="description" defaultValue={row?.description} />
      </label>
      {dish && (
        <>
          <label>
            Category
            <select
              required
              name="category_id"
              defaultValue={item?.category_id}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Price
            <input
              type="number"
              required
              min="0"
              max="9999999999.99"
              step=".01"
              name="price"
              defaultValue={item?.price}
            />
          </label>
          <label>
            Diet
            <select name="diet_label" defaultValue={item?.diet_label}>
              {diets.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <ImageField
            label="Dish image (optional)"
            value={photo}
            onChange={setPhoto}
            onCheck={(n) => check((prev) => prev + n)}
          />
          <small>
            JPG, JPEG, PNG or WebP up to 2 MB. Choose another file to replace
            the image.
          </small>
          <label>
            Dish status
            <DishStatus item={item} />
          </label>
          <small>
            Sold Out keeps the dish on the menu with a label. Hidden removes it
            from the public menu.
          </small>
        </>
      )}
      {!dish && (
        <label>
          <input
            type="checkbox"
            name="active"
            defaultChecked={row?.active ?? true}
          />
          Show on public menu
        </label>
      )}
    </Editor>
  );
}
