import { useState, useRef } from "react";
import { SheetType } from "../types";
import { buildTree, flattenTree } from "../hooks/useFinancialData";
import { SheetData } from "../types";
import { Icon, fmtAmount } from "./ui";

interface Props {
  data: SheetData;
  sheet: SheetType;
  onUpdate: (entryId: number, year: number, value: number | null) => Promise<void>;
  readOnly?: boolean;
}

function Amount({ v }: { v: number | null | undefined }) {
  if (v === null || v === undefined || v === 0) return <span className="text-zinc-300">—</span>;
  return <span className={v < 0 ? "text-neg" : undefined}>{fmtAmount(v)}</span>;
}

interface CellProps {
  entryId: number;
  year: number;
  value: number | null;
  locked: boolean;
  onUpdate: (entryId: number, year: number, value: number | null) => Promise<void>;
}

function EditableCell({ entryId, year, value, locked, onUpdate }: CellProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  if (locked) {
    return (
      <td className="num px-4 h-8 text-right whitespace-nowrap">
        <Amount v={value} />
      </td>
    );
  }

  const startEdit = () => {
    setDraft(value !== null ? String(value) : "");
    setEditing(true);
    setTimeout(() => inputRef.current?.select(), 0);
  };

  const commit = async () => {
    setEditing(false);
    const parsed = draft.trim() === "" ? null : parseFloat(draft.replace(/[\s  ]/g, "").replace(",", "."));
    const newVal = parsed !== null && !isNaN(parsed) ? parsed : null;
    if (newVal !== value) {
      await onUpdate(entryId, year, newVal);
    }
  };

  if (editing) {
    return (
      <td className="px-1.5 h-8">
        <input
          ref={inputRef}
          className="num w-full h-6 text-right rounded border border-accent-500 bg-white px-2 ring-2 ring-accent-100 focus:outline-none"
          value={draft}
          autoFocus
          onChange={e => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={e => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }}
        />
      </td>
    );
  }

  return (
    <td
      className="num px-4 h-8 text-right whitespace-nowrap cursor-text hover:bg-accent-50 hover:shadow-[inset_0_0_0_1px_var(--color-accent-200)]"
      onClick={startEdit}
      title="Cliquer pour modifier"
    >
      <Amount v={value} />
    </td>
  );
}

export default function FinancialTable({ data, sheet, onUpdate, readOnly = false }: Props) {
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());

  const toggle = (id: number) => {
    setCollapsed(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const tree = buildTree(data.entries);
  const rows = flattenTree(tree, collapsed);

  const isBilan = sheet === "BILAN";
  const totalActif = data.entries.find(e => e.entry_key === "total_actif");
  const totalPassif = data.entries.find(e => e.entry_key === "total_passif");

  return (
    <div className="overflow-auto">
      <table className="min-w-full border-collapse text-[13px]">
        <thead className="sticky top-0 z-10">
          <tr className="bg-zinc-50 border-b border-zinc-200 text-[11px] uppercase tracking-[0.04em] text-zinc-500">
            <th className="px-4 h-9 text-left font-medium min-w-[22rem]">Libellé</th>
            {data.years.map(y => (
              <th key={y} className="num px-4 h-9 text-right font-medium min-w-36">{y}</th>
            ))}
            {isBilan && data.years.map(y => (
              <th key={`tx-${y}`} className="num px-4 h-9 text-right font-medium min-w-20">% {y}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((node) => {
            // TR is flat (every row at level 0): only the net result is a grand total there
            const grand = node.is_total && node.level === 0 && (sheet !== "TR" || node.entry_key === "res_net");
            const rowCls = grand
              ? "bg-zinc-50 border-y border-zinc-300 font-semibold text-zinc-900"
              : node.is_total
              ? "border-t border-zinc-300 border-b border-b-zinc-100 font-semibold text-zinc-900"
              : node.is_section_header
              ? "border-b border-zinc-100 font-medium text-zinc-900"
              : "border-b border-zinc-100 text-zinc-700 hover:bg-zinc-50/70";

            const hasChildren = node.children.length > 0;
            const isOpen = !collapsed.has(node.id);

            return (
              <tr key={node.id} className={rowCls}>
                <td className="h-8 pr-4" style={{ paddingLeft: `${12 + node.depth * 18}px` }}>
                  <div className="flex items-center gap-1">
                    {hasChildren ? (
                      <button
                        className="w-5 h-5 flex items-center justify-center rounded text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100"
                        onClick={() => toggle(node.id)}
                        aria-label={isOpen ? "Replier" : "Déplier"}
                      >
                        <Icon name={isOpen ? "chevronDown" : "chevronRight"} size={13} />
                      </button>
                    ) : (
                      <span className="w-5" />
                    )}
                    <span className={node.level === 0 && !node.is_total && node.is_section_header ? "uppercase text-[12px] tracking-[0.03em]" : undefined}>
                      {node.label}
                    </span>
                  </div>
                </td>
                {data.years.map(y => (
                  <EditableCell
                    key={y}
                    entryId={node.id}
                    year={y}
                    value={node.values[String(y)] ?? null}
                    locked={node.is_total || node.is_section_header || readOnly}
                    onUpdate={onUpdate}
                  />
                ))}
                {isBilan && data.years.map(y => {
                  const yk = String(y);
                  const v = node.values[yk] ?? 0;
                  const total = (node.sheet_type === "ACTIF" ? totalActif : totalPassif)?.values[yk] ?? 0;
                  const tx = total !== 0 ? (v / Math.abs(total)) * 100 : null;
                  return (
                    <td key={`tx-${y}`} className="num px-4 h-8 text-right text-[12px] text-zinc-500">
                      {tx !== null && v !== 0 ? `${tx.toFixed(1)} %` : <span className="text-zinc-300">—</span>}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
