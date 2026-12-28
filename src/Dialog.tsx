import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "./shared";

export function Dialog({
  title,
  children,
  close,
  busy = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-heading"
      className="m-auto w-[min(94vw,30rem)] max-h-[90dvh] rounded-2xl bg-white text-stone-900 shadow-xl backdrop:bg-stone-950/40"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy && !ref.current?.querySelector("fieldset:disabled")) close();
      }}
    >
      <div className="flex items-center justify-between gap-3 px-5 pt-4">
        <h2 id="dialog-heading" className="text-xl">
          {title}
        </h2>
        <Button
          variant="ghost"
          className="p-3"
          aria-label="Close dialog"
          disabled={busy}
          onClick={() => {
            if (!ref.current?.querySelector("fieldset:disabled")) close();
          }}
        >
          <X />
        </Button>
      </div>
      <div className="p-5 space-y-4">{children}</div>
    </dialog>
  );
}
