"use client";

import React, { useMemo, useState } from "react";

export interface Column<T> {
  key: keyof T | string;
  header: string;
  align?: "left" | "right";
  render?: (row: T) => React.ReactNode;
}

interface DataTableProps<T extends { id: string }> {
  title: string;
  rows: T[];
  columns: Column<T>[];
  searchPlaceholder?: string;
  isLoading?: boolean;
  error?: string | null;
}

export function DataTable<T extends { id: string }>({
  title,
  rows,
  columns,
  searchPlaceholder = "Filter records...",
  isLoading = false,
  error = null,
}: DataTableProps<T>) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q));
  }, [rows, query]);

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        <input
          type="search"
          aria-label={searchPlaceholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={searchPlaceholder}
          className="w-full sm:w-64 rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
        />
      </div>

      {error ? (
        <div role="alert" className="p-6 text-sm text-rose-700 bg-rose-50">
          {error}
        </div>
      ) : isLoading ? (
        <div className="p-6 space-y-2 animate-pulse" aria-busy="true">
          <div className="h-4 bg-slate-200 rounded w-3/4" />
          <div className="h-4 bg-slate-200 rounded w-1/2" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-500">No matching records found.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                {columns.map((c) => (
                  <th
                    key={String(c.key)}
                    scope="col"
                    className={`px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500 ${
                      c.align === "right" ? "text-right" : "text-left"
                    }`}
                  >
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filtered.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                  {columns.map((c) => (
                    <td
                      key={String(c.key)}
                      className={`px-5 py-3.5 whitespace-nowrap text-slate-700 ${
                        c.align === "right" ? "text-right font-mono" : "text-left"
                      }`}
                    >
                      {c.render ? c.render(row) : String((row as Record<string, unknown>)[String(c.key)] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
