import { useEffect, useState, useRef } from "react";
import { validateImage } from "./data";
import { Eye, Trash2, Upload, X } from "lucide-react";
import { createPortal } from "react-dom";
import { Button, usePhotoUrl } from "./shared";
export type Asset = File | string | null;
export function ImageField({
  label,
  cover,
  value,
  onChange,
  onCheck,
}: {
  onCheck: (delta: number) => void;
  label: string;
  cover?: boolean;
  value: Asset;
  onChange: (asset: Asset) => void;
}) {
  const [checking, check] = useState(false);
  const [preview, setPreview] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [saved, setSaved] = usePhotoUrl(
    typeof value === "string" ? value : undefined,
  );
  const src = value instanceof File ? preview : saved;
  const name = label.replace(" (optional)", "");
  const [error, fail] = useState("");
  useEffect(() => {
    if (!(value instanceof File)) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(value);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);
  return (
    <div className="grid min-w-0 content-start gap-2">
      <label>
        {label}
        <input
          type="file"
          ref={input}
          hidden
          className="hidden!"
          disabled={checking}
          accept=".jpg,.jpeg,.png,.webp,image/png,image/jpeg,image/webp"
          onChange={async (e) => {
            let file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            if (file.size > 2097152) {
              fail("This image exceeds 2 MB. Choose a smaller file.");
              return;
            }
            if (
              /\.jpe?g$/i.test(file.name) &&
              (!file.type || file.type === "image/jpg")
            ) {
              file = new File([file], file.name, { type: "image/jpeg" });
            }
            fail("");
            check(true);
            onCheck(1);
            try {
              await validateImage(file);
              onChange(file);
            } catch {
              fail(
                "Choose a valid JPG, JPEG, PNG or WebP up to 2 MB. Your previous selection is unchanged.",
              );
            } finally {
              check(false);
              onCheck(-1);
            }
          }}
        />
      </label>
      {error && <small role="alert">{error}</small>}
      {value && (
        <div className="flex items-center gap-3 min-w-0">
          {src ? (
            <img
              className={`h-16 ${cover ? "w-28" : "w-16"} shrink-0 rounded-xl border bg-stone-50 object-contain`}
              src={src}
              referrerPolicy="no-referrer"
              alt={name + " preview"}
              onError={() =>
                value instanceof File
                  ? fail("Preview unavailable.")
                  : setSaved(null)
              }
            />
          ) : (
            <small role="status">
              {src === null ? "Preview unavailable." : "Loading preview…"}
            </small>
          )}
          {src && (
            <span className="text-sm text-stone-600 truncate">
              {value instanceof File ? value.name : "Current image"}
            </span>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {value && (
          <Button
            type="button"
            variant="outline"
            aria-label={"Preview " + name.toLowerCase()}
            aria-haspopup="dialog"
            disabled={!src || checking}
            className="px-2 min-h-11 gap-1"
            onClick={() => dialog.current?.showModal()}
          >
            <Eye aria-hidden />
            Preview
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          className="px-2 min-h-11 gap-1"
          disabled={checking}
          aria-label={(value ? "Replace " : "Upload ") + name.toLowerCase()}
          onClick={() => input.current?.click()}
        >
          {!value && <Upload aria-hidden />}
          {checking ? "Checking…" : value ? "Replace" : "Upload image"}
        </Button>
        {value && (
          <Button
            disabled={checking}
            type="button"
            variant="danger"
            className="size-11 p-2"
            title={"Remove " + name.toLowerCase()}
            aria-label={"Remove " + name.toLowerCase()}
            onClick={() => {
              fail("");
              onChange(null);
            }}
          >
            <Trash2 aria-hidden />
          </Button>
        )}
      </div>
      {src &&
        createPortal(
          <dialog
            ref={dialog}
            aria-label={name + " preview"}
            className="m-auto w-fit max-w-[94vw] max-h-[94dvh] rounded-2xl bg-white text-stone-900 shadow-xl backdrop:bg-stone-950/65"
            onClick={(e) => {
              if (e.target === e.currentTarget) dialog.current?.close();
            }}
          >
            <div className="p-3">
              <div className="flex items-center justify-between gap-4 mb-2">
                <h2 className="text-lg">{name}</h2>
                <Button
                  type="button"
                  variant="ghost"
                  aria-label="Close preview"
                  className="size-11 p-2"
                  onClick={() => dialog.current?.close()}
                >
                  <X aria-hidden />
                </Button>
              </div>
              <img
                src={src}
                alt={name}
                referrerPolicy="no-referrer"
                className="mx-auto max-h-[72dvh] max-w-[min(86vw,64rem)] object-contain rounded-xl"
              />
            </div>
          </dialog>,
          document.body,
        )}
    </div>
  );
}
