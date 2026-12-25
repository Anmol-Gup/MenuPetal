import { useState, type FormEvent } from "react";
import {
  db,
  message,
  upload,
  diets,
  type Category,
  type Dish,
  type Restaurant,
} from "./data";
import { Button, Photo } from "./shared";

function value(f: FormData, key: string) {
  return String(f.get(key) ?? "").trim() || null;
}
function link(f: FormData, key: string) {
  const url = value(f, key);
  if (!url) return null;
  try {
    if (url.startsWith("https://") && !/\s/.test(url) && new URL(url).hostname)
      return url;
  } catch {}
  throw Error("Enter a valid HTTPS link.");
}
function ImageField({ path }: { path?: string }) {
  return (
    <div>
      <Photo path={path} />
      <label>
        Upload image (PNG, JPEG or WebP, max 2 MB)
        <input
          name="photo"
          type="file"
          accept="image/png,image/jpeg,image/webp"
        />
      </label>
      {path && !path.startsWith("https://") && (
        <label>
          <input type="checkbox" name="remove" />
          Remove current image
        </label>
      )}
    </div>
  );
}
async function image(f: FormData, id: string, path?: string) {
  const file = f.get("photo") as File;
  if (file?.size) return upload(id, file);
  return f.has("remove") ? null : path || null;
}
function Editor({
  children,
  onSave,
  cancel,
}: {
  children: React.ReactNode;
  onSave: (f: FormData) => Promise<void>;
  cancel?: () => void;
}) {
  const [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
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
    <form className="card" onSubmit={submit}>
      <fieldset disabled={busy} className="grid gap-4 min-w-0">
        {children}
        <p role="alert">{error}</p>
        <div className="flex gap-2">
          <Button>{busy ? "Saving…" : "Save changes"}</Button>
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
export function Profile({
  r,
  done,
}: {
  r?: Restaurant;
  done: (id: string) => void;
}) {
  async function save(f: FormData) {
    const slug = value(f, "slug");
    if (
      r &&
      slug !== r.slug &&
      !confirm(
        "Changing this slug may break previously printed QR codes. Continue and print new codes?",
      )
    )
      return;
    const fields = {
      name: value(f, "name"),
      slug,
      tagline: value(f, "tagline"),
      address: value(f, "address"),
      phone: value(f, "phone"),
      email: value(f, "email"),
      website_url: link(f, "website_url"),
      instagram_url: link(f, "instagram_url"),
      facebook_url: link(f, "facebook_url"),
      currency_code: value(f, "currency_code"),
      theme_color: value(f, "theme_color"),
      published: f.has("published"),
      logo_url: r ? await image(f, r.id, r.logo_url) : null,
    };
    const table = db!.from("restaurants");
    const { data, error } = await (
      r ? table.update(fields).eq("id", r.id) : table.insert(fields)
    )
      .select("id")
      .single();
    if (error)
      throw error.code === "23505"
        ? Error("That slug is taken. Try another.")
        : error;
    done(data.id);
  }
  return (
    <Editor onSave={save}>
      <label>
        Restaurant name
        <input
          required
          pattern=".*\S.*"
          name="name"
          maxLength={80}
          defaultValue={r?.name}
        />
      </label>
      <label>
        Menu slug · /menu/
        <input
          required
          name="slug"
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          placeholder="the-spice-kitchen"
          minLength={3}
          maxLength={64}
          defaultValue={r?.slug}
        />
      </label>
      <small>
        Use 3–64 lowercase letters, numbers and single hyphens. Changing this
        link may break printed QR codes.
      </small>
      {r ? (
        <>
          <h3>Restaurant logo</h3>
          <ImageField path={r.logo_url} />
        </>
      ) : (
        <small>Save the restaurant first to upload a logo.</small>
      )}
      {(
        [
          "tagline",
          "address",
          "phone",
          "email",
          "website_url",
          "instagram_url",
          "facebook_url",
        ] as const
      ).map((k) => (
        <label key={k} className="capitalize">
          {k.replace("_", " ")}
          <input
            type={k.endsWith("url") ? "url" : k === "email" ? "email" : "text"}
            name={k}
            defaultValue={r?.[k] ?? ""}
          />
        </label>
      ))}
      <label>
        Theme color
        <input
          type="color"
          name="theme_color"
          defaultValue={r?.theme_color || "#c44408"}
        />
      </label>
      <label>
        Currency (ISO code)
        <input
          name="currency_code"
          required
          pattern="[A-Z]{3}"
          defaultValue={r?.currency_code || "INR"}
        />
      </label>
      <label>
        <input type="checkbox" name="published" defaultChecked={r?.published} />
        Published · visible to everyone
      </label>
    </Editor>
  );
}
export function Entry({
  rid,
  categories,
  dish,
  row,
  done,
  cancel,
}: {
  rid: string;
  categories: Category[];
  dish: boolean;
  row?: Dish | Category;
  done: () => void;
  cancel: () => void;
}) {
  const item = row && "dish_name" in row ? row : undefined;
  async function save(f: FormData) {
    const common = {
      restaurant_id: rid,
      description: value(f, "description"),
      sort_order: Number(f.get("sort_order")),
      active: f.has("active"),
    };
    const url = link(f, "image_url");
    const fields = dish
      ? {
          ...common,
          dish_name: value(f, "name"),
          price: value(f, "price"),
          available: f.has("available"),
          category_id: value(f, "category_id"),
          diet_label: value(f, "diet_label"),
          image_url: await image(
            f,
            rid,
            url ||
              (item?.image_url?.startsWith("https://")
                ? undefined
                : item?.image_url),
          ),
        }
      : { ...common, name: value(f, "name") };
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
    <Editor onSave={save} cancel={cancel}>
      <label>
        {dish ? "Dish" : "Category"} name
        <input
          required
          pattern=".*\S.*"
          name="name"
          maxLength={80}
          defaultValue={row && ("name" in row ? row.name : row.dish_name)}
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
          <label>
            Image URL (HTTPS)
            <input
              type="url"
              name="image_url"
              defaultValue={
                item?.image_url?.startsWith("https://") ? item.image_url : ""
              }
            />
          </label>
          <ImageField path={item?.image_url} />
          <label>
            <input
              type="checkbox"
              name="available"
              defaultChecked={item?.available ?? true}
            />
            Available
          </label>
        </>
      )}
      <label>
        Sort order (lowest first)
        <input
          type="number"
          required
          name="sort_order"
          defaultValue={row?.sort_order ?? 0}
        />
      </label>
      <label>
        <input
          type="checkbox"
          name="active"
          defaultChecked={row?.active ?? true}
        />
        Active
      </label>
    </Editor>
  );
}
