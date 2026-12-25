import type { ComponentProps } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
const variants = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 font-semibold text-sm transition-colors disabled:opacity-50 focus-visible:ring-2 ring-orange-500",
  {
    variants: {
      variant: {
        default: "bg-orange-700 text-white hover:bg-orange-800",
        outline: "border bg-white text-stone-800 hover:bg-orange-50",
        ghost: "hover:bg-orange-50",
        danger: "text-red-700 hover:bg-red-50",
      },
    },
    defaultVariants: { variant: "default" },
  },
);
export function Button({
  asChild,
  variant,
  className,
  ...props
}: ComponentProps<"button"> &
  VariantProps<typeof variants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp className={twMerge(variants({ variant }), className)} {...props} />
  );
}
