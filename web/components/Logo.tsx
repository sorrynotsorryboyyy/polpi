import { MascotHead } from "./Mascot";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <MascotHead className="h-9 w-9" />
      <span className="font-display text-2xl font-bold tracking-tight">polpi</span>
    </span>
  );
}
