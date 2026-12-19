import { useState } from "react";
import { LuChevronDown, LuChevronUp } from "react-icons/lu";

export function Td({ children, className = "" }) {
  return (
    <td className={`py-3.5 px-4 sm:px-5 whitespace-nowrap ${className}`}>
      {children}
    </td>
  );
}

function MobileAccordionCard({ card, isOpen, onToggle }) {
  const { topLeft, topRight, bottomLeft, details = [] } = card;

  return (
    <div className="bg-white rounded-2xl border border-border-main shadow-2xs overflow-hidden transition-colors">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="w-full p-4 flex items-center justify-between gap-3 text-left bg-white cursor-pointer [-webkit-tap-highlight-color:transparent]"
      >
        <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 flex-1 min-w-0">
          <div className="min-w-0">
            <span className="text-[11px] font-medium text-slate-400 block">
              {topLeft.label}
            </span>
            <div className="text-sm font-bold text-slate-900 truncate mt-0.5">
              {topLeft.value}
            </div>
          </div>

          {topRight && (
            <div className="min-w-0 text-right">
              <span className="text-[11px] font-medium text-slate-400 block">
                {topRight.label}
              </span>
              <div className="mt-0.5 flex justify-end">{topRight.value}</div>
            </div>
          )}

          {bottomLeft && (
            <div className="col-span-2 min-w-0 pt-1 border-t border-border-main/60 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-500">
                {bottomLeft.label}
              </span>
              <div
                className={`text-sm font-extrabold tabular-nums truncate ${
                  bottomLeft.valueClass || "text-slate-900"
                }`}
              >
                {bottomLeft.value}
              </div>
            </div>
          )}
        </div>

        <span
          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-surface-card transition-colors ${
            isOpen ? "text-slate-800" : "text-slate-500"
          }`}
        >
          {isOpen ? (
            <LuChevronUp className="w-4 h-4" />
          ) : (
            <LuChevronDown className="w-4 h-4" />
          )}
        </span>
      </button>

      {isOpen && details.length > 0 && (
        <div className="px-4 py-3.5 bg-surface-card border-t border-border-main space-y-2.5">
          {details.map((row) => (
            <div
              key={row.label}
              className="flex items-start justify-between gap-4 text-xs"
            >
              <span className="text-slate-500 shrink-0">{row.label}</span>
              <div className="font-semibold text-slate-800 text-right wrap-break-word">
                {row.value}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Tabel({
  headers = [],
  data = [],
  renderRow,
  mobileCard,
  getRowKey = (item, idx) => item.id ?? idx,
  emptyMessage = "Tidak ada data.",
  align = "left",
  headerAlign = "center",
  rightAlignLast = false,
  itemsPerPage = 10,
}) {
  const [openRowKey, setOpenRowKey] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);

  const toggleRow = (key) => {
    setOpenRowKey((prev) => (prev === key ? null : key));
  };

  const showPagination = data.length > itemsPerPage;
  const totalPages = Math.max(1, Math.ceil(data.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * itemsPerPage;
  const paginatedData = data.slice(startIndex, startIndex + itemsPerPage);

  const tableAlign =
    align === "center"
      ? "border-collapse [&_td]:text-center"
      : "text-left border-collapse";

  return (
    <div>
      {/* Mobile & Tablet (< 1024px) */}
      {mobileCard && (
        <div className="space-y-3 lg:hidden">
          {paginatedData.length === 0 ? (
            <div className="bg-white rounded-2xl border border-border-main p-6 text-center text-xs text-slate-400">
              {emptyMessage}
            </div>
          ) : (
            paginatedData.map((item, idx) => {
              const key = getRowKey(item, startIndex + idx);
              return (
                <MobileAccordionCard
                  key={key}
                  card={mobileCard(item)}
                  isOpen={openRowKey === key}
                  onToggle={() => toggleRow(key)}
                />
              );
            })
          )}
        </div>
      )}

      {/* Desktop (>= 1024px) */}
      <div
        className={`${mobileCard ? "hidden lg:block" : "block"} ${
          showPagination ? "rounded-t-2xl" : "rounded-2xl"
        } bg-white border border-border-main shadow-2xs overflow-hidden`}
      >
        <div className="overflow-x-auto">
          <table className={`w-full ${tableAlign}`}>
            <thead>
              <tr className="border-b border-brand-mint-border divide-x divide-brand-mint-border/70 bg-brand-mint/70 text-brand-primary text-xs font-bold uppercase tracking-wider">
                {headers.map((header, idx) => {
                  const isLast = idx === headers.length - 1;
                  const alignClass =
                    isLast && rightAlignLast
                      ? "text-right"
                      : headerAlign === "center" || align === "center"
                        ? "text-center"
                        : "";

                  return (
                    <th key={header} className={`py-3.5 px-5 ${alignClass}`}>
                      {header}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody
              className={`divide-y divide-brand-mint-border/60 text-sm ${
                paginatedData.length > 0
                  ? "[&>tr]:divide-x [&>tr]:divide-brand-mint-border/50 [&>tr:nth-child(odd)]:bg-white [&>tr:nth-child(even)]:bg-brand-mint/20 lg:[&>tr]:hover:bg-brand-mint/75 lg:[&>tr]:hover:shadow-[inset_3px_0_0_var(--color-brand-primary)] [&>tr]:transition-colors"
                  : ""
              }`}
            >
              {paginatedData.length === 0 ? (
                <tr>
                  <td
                    colSpan={headers.length}
                    className="py-8 text-center text-xs text-slate-400"
                  >
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                paginatedData.map((item, idx) =>
                  renderRow(item, startIndex + idx),
                )
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {showPagination && (
        <div className="mt-3 lg:mt-0 px-4 sm:px-5 py-3 bg-surface-card border border-border-main lg:border-t-0 rounded-2xl lg:rounded-t-none flex flex-col sm:flex-row justify-between items-center gap-3">
          <span className="text-xs text-slate-600 tabular-nums">
            Menampilkan <strong>{startIndex + 1}</strong> -{" "}
            <strong>{Math.min(startIndex + itemsPerPage, data.length)}</strong>{" "}
            dari <strong>{data.length}</strong> data
          </span>

          <div className="flex items-center gap-2 text-xs sm:text-sm">
            <button
              type="button"
              onClick={() => setCurrentPage(Math.max(safePage - 1, 1))}
              disabled={safePage === 1}
              className="px-3.5 py-1.5 rounded-lg border border-border-main bg-white text-slate-700 disabled:opacity-45 disabled:cursor-not-allowed lg:hover:bg-brand-mint/50 lg:hover:border-brand-mint-border transition-colors font-semibold cursor-pointer [-webkit-tap-highlight-color:transparent]"
            >
              Prev
            </button>
            <span className="text-xs font-bold text-brand-primary px-2 tabular-nums">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage(Math.min(safePage + 1, totalPages))}
              disabled={safePage === totalPages}
              className="px-3.5 py-1.5 rounded-lg border border-border-main bg-white text-slate-700 disabled:opacity-45 disabled:cursor-not-allowed lg:hover:bg-brand-mint/50 lg:hover:border-brand-mint-border transition-colors font-semibold cursor-pointer [-webkit-tap-highlight-color:transparent]"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
