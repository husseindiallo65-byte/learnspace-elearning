import { cn } from "@/lib/utils";

const Card = ({ className, ...props }) => (
  <div className={cn("flex flex-col overflow-hidden rounded-lg border border-border bg-card text-card-foreground", className)} {...props} />
);
const CardContent = ({ className, ...props }) => <div className={cn("flex flex-1 flex-col gap-3 p-5", className)} {...props} />;
const CardFooter = ({ className, ...props }) => <div className={cn("flex items-center gap-3 border-t border-border px-5 py-4", className)} {...props} />;
const CardTitle = ({ className, ...props }) => <h3 className={cn("font-display text-lg font-bold leading-snug tracking-tight", className)} {...props} />;
const CardDescription = ({ className, ...props }) => <p className={cn("text-sm leading-relaxed text-muted-foreground", className)} {...props} />;

export { Card, CardContent, CardFooter, CardTitle, CardDescription };
