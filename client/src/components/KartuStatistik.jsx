const GRID_COLS = {
  2: "grid-cols-2",
  3: "grid-cols-1 md:grid-cols-3",
  4: "grid-cols-2 lg:grid-cols-4",
};

export function GridKartuStatistik({ cols = 4, children }) {
  return (
    <div
      className={`grid ${GRID_COLS[cols] || GRID_COLS[4]} gap-3 sm:gap-4 items-stretch`}
    >
      {children}
    </div>
  );
}

export default function KartuStatistik({
  title,
  value,
  subtitle,
  icon,
  valueColor = "text-slate-900",
  subColor = "text-slate-400",
  children,
}) {
  return (
    <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-border-main shadow-2xs flex flex-col justify-between hover:shadow-sm transition min-w-0 h-full">
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-2">
          <p
            title={typeof title === "string" ? title : undefined}
            className="text-[11px] sm:text-xs font-semibold text-slate-500 line-clamp-2 leading-snug"
          >
            {title}
          </p>
          {icon && (
            <span className="p-1.5 rounded-lg bg-surface-card text-brand-primary shrink-0">
              {icon}
            </span>
          )}
        </div>

        <h3
          className={`text-[15px] sm:text-xl lg:text-2xl font-extrabold mt-1.5 sm:mt-2 tracking-tight tabular-nums leading-tight wrap-break-word ${valueColor}`}
        >
          {value}
        </h3>
      </div>

      {children ? (
        <div className="mt-3 sm:mt-4 min-w-0">{children}</div>
      ) : (
        subtitle && (
          <p
            className={`text-[11px] sm:text-xs font-medium mt-3 sm:mt-4 leading-snug ${subColor}`}
          >
            {subtitle}
          </p>
        )
      )}
    </div>
  );
}
