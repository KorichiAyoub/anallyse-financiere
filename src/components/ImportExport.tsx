import { useState } from "react";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { open } from "@tauri-apps/plugin-dialog";
import { SheetData, SheetType, ImportRow } from "../types";
import { flattenTree, buildTree } from "../hooks/useFinancialData";
import { invokeTauri, isTauriRuntime } from "../lib/tauri";
import { parseWorkbook, type TargetSheet } from "../lib/excelImport";
import { Button, Icon } from "./ui";

interface Props {
  sheet: SheetType;
  data: SheetData | null;
  onImportDone: () => void;
}

const SHEET_NAMES: Record<string, string> = {
  ACTIF: "Actif",
  PASSIF: "Passif",
  TR: "Compte de résultat",
  BILAN: "Bilan financier",
};

type Status = { tone: "ok" | "error"; text: string; details?: string[] } | null;

export default function ImportExport({ sheet, data, onImportDone }: Props) {
  const [status, setStatus] = useState<Status>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [busy, setBusy] = useState(false);
  const tauriMode = isTauriRuntime();

  /** Write bytes via Rust → OS Downloads folder (avoids Tauri WebView download restrictions) */
  const saveViaRust = async (filename: string, bytes: Uint8Array): Promise<string> => {
    return invokeTauri<string>("save_file", { filename, data: Array.from(bytes) });
  };

  const handleImport = async () => {
    if (!tauriMode) return;

    // Native dialog instead of <input type="file">: WebView2 (Windows) never
    // opens a picker for the HTML input, so the button appeared to do nothing.
    let selected: string | null;
    try {
      selected = (await open({
        multiple: false,
        directory: false,
        filters: [{ name: "Excel", extensions: ["xlsx", "xls", "xlsm"] }],
      })) as string | null;
    } catch (err) {
      setStatus({ tone: "error", text: `Impossible d'ouvrir le sélecteur de fichier : ${err}` });
      return;
    }
    if (!selected) return; // user cancelled

    setBusy(true);
    setStatus(null);
    setShowDetails(false);
    try {
      const bytes = await invokeTauri<number[]>("read_file_bytes", { path: selected });
      const wb = XLSX.read(Uint8Array.from(bytes), { type: "array" });

      const current = sheet === "BILAN" ? null : (sheet as TargetSheet);
      const fallbackYear = data?.years.length ? data.years[data.years.length - 1] : null;
      const parsed = parseWorkbook(wb, current, fallbackYear);

      if (parsed.length === 0) {
        setStatus({
          tone: "error",
          text: "Aucun état reconnu dans ce fichier.",
          details: [
            `Feuilles trouvées : ${wb.SheetNames.join(", ")}`,
            "Nommez les feuilles « Actif », « Passif » et « TR » (ou « Compte de résultat »), avec une colonne « Libellé » et une colonne par exercice (ex. « Exercice 2025 », « Net 2025 », « 2024 »).",
          ],
        });
        return;
      }

      const summary: string[] = [];
      const details: string[] = [];
      let total = 0;

      for (const p of parsed) {
        // Resolve entry_key -> label stored in the database
        const sheetData = await invokeTauri<SheetData>("get_sheet_data", { sheetType: p.target });
        const labelByKey = new Map(
          sheetData.entries.filter((e) => e.entry_key).map((e) => [e.entry_key as string, e.label]),
        );
        const rows: ImportRow[] = p.values
          .filter((v) => labelByKey.has(v.key))
          .map((v) => ({ label: labelByKey.get(v.key)!, year: v.year, value: v.value }));

        const count = await invokeTauri<number>("import_values", { rows, sheetType: p.target });
        total += count;

        for (const [yearStr, byKey] of Object.entries(p.amorts)) {
          const year = Number(yearStr);
          for (const [amortKey, amort] of Object.entries(byKey)) {
            await invokeTauri("set_actif_amort", { year, amortKey, amort });
          }
          const amortAnc = (byKey.imm_incorp ?? 0) + (byKey.imm_corp ?? 0);
          const provStocks = byKey.stocks ?? 0;
          const provCreances = byKey.creances ?? 0;
          if (amortAnc + provStocks + provCreances > 0) {
            await invokeTauri("set_retraitement_values", { year, amortAnc, provStocks, provCreances });
          }
        }

        const postes = new Set(p.values.map((v) => v.key)).size;
        summary.push(`${SHEET_NAMES[p.target]} ${p.years.join(", ")}`);
        details.push(`${SHEET_NAMES[p.target]} (feuille « ${p.sheetName} ») — ${postes} postes, exercice${p.years.length > 1 ? "s" : ""} ${p.years.join(", ")}`);
        if (p.unmatched.length) {
          details.push(`  Lignes non reconnues : ${p.unmatched.join(" · ")}`);
        }
      }

      const missing = (["ACTIF", "PASSIF", "TR"] as TargetSheet[]).filter((t) => !parsed.some((p) => p.target === t));
      if (missing.length) {
        details.push(`Absent du fichier : ${missing.map((m) => SHEET_NAMES[m]).join(", ")}`);
      }

      setStatus({ tone: "ok", text: `${total} valeurs importées — ${summary.join(" · ")}`, details });
      onImportDone();
    } catch (err) {
      setStatus({ tone: "error", text: `Erreur d'import : ${err}` });
    } finally {
      setBusy(false);
    }
  };

  const exportExcel = async () => {
    if (!tauriMode || !data) return;
    setBusy(true);
    setStatus(null);
    try {
      const tree = buildTree(data.entries);
      const flat = flattenTree(tree, new Set());

      const headerRow = ["LIBELLÉ", ...data.years.map(String)];
      const dataRows = flat.map(node => [
        node.label,
        ...data.years.map(y => node.values[String(y)] ?? ""),
      ]);

      const ws = XLSX.utils.aoa_to_sheet([headerRow, ...dataRows]);
      ws["!cols"] = [{ wch: 48 }, ...data.years.map(() => ({ wch: 18 }))];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, sheet);
      const wbout: ArrayBuffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });

      const path = await saveViaRust(`${sheet}_export.xlsx`, new Uint8Array(wbout));
      setStatus({ tone: "ok", text: `Enregistré : ${path}` });
    } catch (e) {
      setStatus({ tone: "error", text: `Erreur d'export : ${e}` });
    } finally {
      setBusy(false);
    }
  };

  const exportPDF = async () => {
    if (!tauriMode || !data) return;
    setBusy(true);
    setStatus(null);
    try {
      const tree = buildTree(data.entries);
      const flat = flattenTree(tree, new Set());

      const doc = new jsPDF({ orientation: "landscape", format: "a4" });
      doc.setFontSize(13);
      doc.text(`${SHEET_NAMES[sheet] ?? sheet} — Analyse financière`, 14, 14);

      const fmt = (v: number | null | undefined) => {
        if (v === null || v === undefined || v === 0) return "";
        return new Intl.NumberFormat("fr-DZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
      };

      const head = [["Libellé", ...data.years.map(String)]];
      const body = flat.map(node => [
        node.label,
        ...data.years.map(y => fmt(node.values[String(y)])),
      ]);

      autoTable(doc, {
        head,
        body,
        startY: 20,
        styles: { fontSize: 7.5, cellPadding: 1.6, lineColor: [228, 228, 231], lineWidth: 0.1 },
        headStyles: { fillColor: [244, 244, 245], textColor: [63, 63, 70], fontStyle: "bold" },
        columnStyles: Object.fromEntries(data.years.map((_, i) => [i + 1, { halign: "right" }])),
        didParseCell: (cell) => {
          if (cell.section === "body") {
            const node = flat[cell.row.index];
            if (node?.is_total || node?.is_section_header) {
              cell.cell.styles.fontStyle = "bold";
            }
            if (node?.is_total && node.level === 0) {
              cell.cell.styles.fillColor = [244, 244, 245];
            }
          }
        },
      });

      const pdfBytes = doc.output("arraybuffer");
      const path = await saveViaRust(`${sheet}_etat.pdf`, new Uint8Array(pdfBytes));
      setStatus({ tone: "ok", text: `Enregistré : ${path}` });
    } catch (e) {
      setStatus({ tone: "error", text: `Erreur d'export : ${e}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 min-w-0">
      <div className="flex items-center gap-2 flex-wrap">
        <Button variant="primary" icon="upload" onClick={handleImport} disabled={busy || !tauriMode}>
          {busy ? "Traitement…" : "Importer Excel"}
        </Button>
        <Button icon="download" onClick={exportExcel} disabled={!data || busy || !tauriMode}>
          Excel
        </Button>
        <Button icon="file" onClick={exportPDF} disabled={!data || busy || sheet === "BILAN" || !tauriMode}>
          PDF
        </Button>
      </div>
      {status && (
        <div
          className={`flex items-start gap-2 text-[12px] ${status.tone === "ok" ? "text-pos" : "text-neg"}`}
        >
          <Icon name={status.tone === "ok" ? "check" : "alert"} size={14} className="mt-px" />
          <div className="min-w-0">
            <span>{status.text}</span>
            {status.details && status.details.length > 0 && (
              <button
                onClick={() => setShowDetails((s) => !s)}
                className="ml-2 text-zinc-500 underline underline-offset-2 hover:text-zinc-800"
              >
                {showDetails ? "Masquer" : "Détails"}
              </button>
            )}
            {showDetails && status.details && (
              <ul className="mt-1 space-y-0.5 text-zinc-600">
                {status.details.map((d, i) => <li key={i} className="whitespace-pre-wrap">{d}</li>)}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
