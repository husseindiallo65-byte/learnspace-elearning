import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "relative isolate inline-flex shrink-0 cursor-pointer items-center overflow-hidden transition-[transform,color,background-color,border-color] duration-300 ease-out active:scale-[0.98] motion-safe:hover:-translate-y-px before:absolute before:inset-0 before:-z-10 before:origin-left before:scale-x-0 before:transition-transform before:duration-300 before:ease-out hover:before:scale-x-100 motion-reduce:before:transition-none motion-reduce:before:duration-0 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-transparent text-sm font-semibold disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-ink text-white before:bg-primary hover:text-ink",
        accent: "bg-primary text-primary-foreground before:bg-ink hover:text-primary",
        outline: "border-border bg-background text-foreground before:bg-ink hover:border-ink hover:text-white",
        secondary: "bg-secondary text-secondary-foreground before:bg-ink hover:text-white",
        ghost: "text-foreground before:bg-ink hover:text-white",
        link: "text-foreground underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-5",
        sm: "h-9 px-3.5",
        lg: "h-12 px-6 text-[15px]",
        icon: "size-10",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({ className, variant, size, asChild = false, ...props }) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export { Button, buttonVariants };
