export function SkeletonCard() {
  return (
    <div className="card animate-pulse p-5">
      <div className="h-3.5 w-24 rounded bg-slate-200 dark:bg-slate-800" />
      <div className="mt-3 h-8 w-16 rounded bg-slate-200 dark:bg-slate-800" />
      <div className="mt-2 h-3 w-32 rounded bg-slate-200 dark:bg-slate-800" />
    </div>
  );
}

export function SkeletonRows({ rows = 5 }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-12 w-full animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70"
        />
      ))}
    </div>
  );
}

