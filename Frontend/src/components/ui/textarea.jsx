import { cn } from "@/lib/utils";

function Textarea({ className, ...props }) {
  return (
    <textarea
      className={cn(
        "min-h-32 w-full resize-y rounded-md border border-input bg-background px-3.5 py-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ink disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
