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
  const [sizes, setSizes] = useState(item?.portions ?? []);
  const [multiple, enableSizes] = useState(!!sizes.length);
  function addSize(name = "") {
    setSizes((old) => [
      ...old,
      { id: crypto.randomUUID(), name, price: NaN, available: true },
    ]);
  }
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
    const portions = multiple
      ? sizes.map((p) => ({
          id: p.id,
          name: String(f.get("label-" + p.id)).trim(),
          price: Number(f.get("price-" + p.id)),
          available: f.get("status-" + p.id) === "available",
        }))
      : [];
    const labels = portions.map((p) => p.name.toLowerCase());
    if (labels.includes("") || new Set(labels).size !== labels.length)
      throw Error("Give each portion a different name.");
    const fields = dish
      ? {
          ...common,
          dish_name: name,
          category_id: category,
          price: multiple
            ? Math.min(...portions.map((p) => p.price))
            : value(f, "price"),
          ...(multiple || item?.portions?.length ? { portions } : {}),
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
          <label className="flex items-center gap-2 min-h-11">
            <input
              type="checkbox"
              checked={multiple}
              onChange={(e) => {
                enableSizes(e.target.checked);
                if (e.target.checked && !sizes.length) {
                  addSize("Half plate");
                  addSize("Full plate");
                }
              }}
            />
            Offer different portion sizes
          </label>
          <fieldset hidden={multiple} disabled={multiple} className="min-w-0">
            <label>
              Price
              <input
                type="text"
                inputMode="decimal"
                pattern="[0-9]{1,10}(\.[0-9]{1,2})?"
                title="Enter an amount such as 229 or 229.50"
                required
                name="price"
                defaultValue={item?.price}
              />
            </label>
          </fieldset>
          {multiple && (
            <div className="space-y-3">
              <p className="text-sm">
                Set a price for each size. Marking the dish sold out or hidden
                applies to every size.
              </p>
              {sizes.map((p, index) => (
                <fieldset
                  key={p.id}
                  className="min-w-0 rounded-xl border p-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto] items-end"
                >
                  <legend className="text-sm font-semibold">
                    Portion {index + 1}
                  </legend>
                  <label>
                    Size
                    <input
                      required
                      maxLength={40}
                      name={"label-" + p.id}
                      defaultValue={p.name}
                      placeholder="e.g. 500 g"
                    />
                  </label>
                  <label>
                    Price
                    <input
                      name={"price-" + p.id}
                      required
                      type="text"
                      inputMode="decimal"
                      pattern="[0-9]{1,10}(\.[0-9]{1,2})?"
                      title="Enter an amount such as 229 or 229.50"
                      defaultValue={Number.isFinite(p.price) ? p.price : ""}
                    />
                  </label>
                  <label>
                    Status
                    <select
                      name={"status-" + p.id}
                      defaultValue={p.available ? "available" : "sold"}
                    >
                      <option value="available">Available</option>
                      <option value="sold">Sold out</option>
                    </select>
                  </label>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={sizes.length === 1}
                    aria-label={"Remove portion " + (index + 1)}
                    onClick={() =>
                      setSizes((old) => old.filter((x) => x.id !== p.id))
                    }
                  >
                    Remove
                  </Button>
                </fieldset>
              ))}
              <Button
                type="button"
                variant="outline"
                disabled={sizes.length >= 20}
                onClick={() => addSize()}
              >
                + Add portion
              </Button>
            </div>
          )}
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
