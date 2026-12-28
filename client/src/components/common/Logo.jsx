export function Logo({ collapsed = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#1E40AF] bg-[#1D4ED8] text-white">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M4 7.5L12 3L20 7.5V16.5L12 21L4 16.5V7.5Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 12.2L10.9 14.6L15.8 9.6"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <p className="text-sm font-bold tracking-tight text-[#181B1F] dark:text-[#F3F4F6]">
            Env<span className="text-[#1D4ED8] dark:text-[#60A5FA]">Sync</span>
          </p>
          <p className="truncate font-mono text-[10px] uppercase tracking-wider text-[#6B7280] dark:text-[#9CA3AF]">
            config audit
          </p>
        </div>
      )}
    </div>
  );
}
