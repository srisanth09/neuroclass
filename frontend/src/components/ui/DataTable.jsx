/**
 * Reusable dark-mode responsive data table supporting loading and empty states.
 */

import { LoadingSpinner } from "./FormAndFeedback";

export default function DataTable({
  columns,
  rows,
  keyExtractor = (row) => row.id,
  loading = false,
  emptyState = null,
}) {
  if (loading) {
    return <LoadingSpinner label="Loading records..." />;
  }

  if (!rows || rows.length === 0) {
    return (
      emptyState || (
        <p className="py-10 text-center text-sm text-slate-400">
          No records found.
        </p>
      )
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-[#1A263A] text-left text-sm">
        <thead className="bg-[#090E18]">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={`whitespace-nowrap px-5 py-3 text-[11px] font-semibold uppercase tracking-widest text-slate-400 ${column.headerClassName || ""}`}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#162033]">
          {rows.map((row) => (
            <tr
              key={keyExtractor(row)}
              className="transition-colors hover:bg-[#111B2D]"
            >
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={`whitespace-nowrap px-5 py-3.5 text-slate-300 ${column.cellClassName || ""}`}
                >
                  {column.render ? column.render(row) : row[column.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
