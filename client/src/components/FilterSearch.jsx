import { LuSearch } from "react-icons/lu";

export default function FilterSearch({
  filters = [],
  search,
  onSearchChange,
  searchPlaceholder = "Cari data...",
}) {
  const hasFilters = filters.length > 0;
  const hasSearch = Boolean(onSearchChange);

  return (
    <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      {/* Daftar Dropdown Filter */}
      {hasFilters && (
        <div
          className={`w-full sm:w-auto grid gap-2.5 sm:flex sm:flex-wrap sm:items-center ${
            filters.length === 1 ? "grid-cols-1" : "grid-cols-2"
          }`}
        >
          {filters.map((filter, idx) => (
            <select
              key={filter.key ?? idx}
              value={filter.value}
              onChange={(e) => filter.onChange(e.target.value)}
              className={`w-full sm:w-auto min-w-0 px-3.5 py-2.5 rounded-xl border border-border-main bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary cursor-pointer ${
                filters.length > 2 &&
                idx === filters.length - 1 &&
                filters.length % 2 === 1
                  ? "col-span-2 sm:col-span-1"
                  : ""
              }`}
            >
              {filter.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          ))}
        </div>
      )}

      {/* Search (opsional, muncul jika onSearchChange diisi) */}
      {hasSearch && (
        <div
          className={`relative w-full ${
            hasFilters ? "sm:flex-1 sm:max-w-md" : "sm:max-w-md"
          }`}
        >
          <LuSearch className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full text-xs bg-white border border-border-main rounded-xl py-2.5 pl-9 pr-3 text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary"
          />
        </div>
      )}
    </div>
  );
}
