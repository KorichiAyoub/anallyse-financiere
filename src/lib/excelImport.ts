import * as XLSX from "xlsx";

/**
 * Parsing of SCF financial statements from Excel workbooks.
 *
 * Accountants' files differ in layout: labels in column A or B, header row on
 * line 1 or 4, year headers like "2025", "Exercice 2025", "réalisation 2025",
 * "N" / "N-1", or a Brut / Amort. / Net block for the actif. Labels also vary
 * ("Charges de personnels", "Dot aux amortissements…", curly apostrophes,
 * trailing spaces). Rows are therefore matched to entries by `entry_key`
 * through tolerant patterns rather than by exact label.
 */

export type TargetSheet = "ACTIF" | "PASSIF" | "TR";

export interface ParsedValue {
  key: string;
  year: number;
  value: number | null;
}

export interface ParsedSheet {
  sheetName: string;
  target: TargetSheet;
  years: number[];
  values: ParsedValue[];
  /** year -> amort key (imm_incorp, imm_corp, stocks, creances) -> amount */
  amorts: Record<number, Record<string, number>>;
  /** Labels carrying a value that matched no entry (totals excluded). */
  unmatched: string[];
}

export function normalize(s: unknown): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/\(\d\)/g, " ")
    .replace(/[^a-z0-9%]+/g, " ")
    .trim();
}

/** Strip SCF roman-numeral prefixes such as "IV- Excédent…" or "VIII.RESULTAT…". */
function stripRoman(s: string): string {
  return s.replace(/^(i|ii|iii|iv|v|vi|vii|viii|ix|x)\s+(?=[a-z])/, "");
}

type Rule = [key: string, pattern: RegExp];

const RULES: Record<TargetSheet, Rule[]> = {
  ACTIF: [
    ["ecart_acq", /^ecart d ?acquisition/],
    ["imm_incorp", /^immobilisations? incorporelles?/],
    ["imm_encours", /^immobilisations? en cours/],
    ["imm_concession", /^immobilisations? en concession/],
    ["imm_fin", /^immobilisations? financieres?/],
    ["autres_imm_corp", /^autres immobilisations? corp/],
    ["imm_corp", /^immobilisations? corporelles?/],
    ["terrains", /^terrains?\b/],
    ["batiments", /^batiments?\b/],
    ["titres_equiv", /^titres mis en equivalence/],
    ["autres_part", /^autres participations/],
    ["autres_titres", /^autres titres immobilises/],
    ["prets_nc", /^prets et (autres )?actifs fin/],
    ["ida", /^impots differes? actif/],
    ["stocks", /^stocks?\b/],
    ["creances", /^creances et emplois assimiles/],
    ["clients", /^clients?\b/],
    ["autres_deb", /^autres debiteurs/],
    ["impots_ac", /^impots et assimiles/],
    ["autres_crean", /^autres creances/],
    ["dispos", /^disponibilites/],
    ["placements", /^placements/],
    ["tres_actif", /^tresorerie( actif)?$/],
  ],
  PASSIF: [
    ["cap_non_appele", /^capital non appele/],
    ["capital", /^capital (emis|social)/],
    ["primes_res", /^(primes et )?reserves/],
    ["ecart_reeval", /^ecart de reevaluation/],
    ["ecart_equiv", /^ecart d ?equivalence/],
    ["resultat_net_p", /^resultat net/],
    ["autres_cp", /^(autres capitaux propres|report a nouveau)/],
    ["part_soc", /^part de la societe consolidante?/],
    ["part_min", /^part des minoritaires/],
    ["emprunts", /^emprunts/],
    ["idp", /^impots differes?/],
    ["autres_dettes_nc", /^autres dettes non courantes/],
    ["provisions", /^provisions/],
    ["fournisseurs", /^fournisseurs/],
    ["impots_pc", /^impots$/],
    ["autres_dettes_c", /^autres dettes$/],
    ["tres_passif", /^tresorerie passif/],
  ],
  TR: [
    ["ventes", /^(ventes? (et|de) (produits|marchandises)|chiffre d ?affaires)/],
    ["var_stocks", /^variation (des )?stocks/],
    ["prod_immob", /^production immobilisee/],
    ["subventions", /^subventions? d ?exploitation/],
    ["achats", /^achats consommes/],
    ["services_ext", /^services exterieurs/],
    ["charges_pers", /^charges de personnels?/],
    ["impots_taxes", /^impots taxes/],
    ["autres_prod_op", /^autres produits operationnels?/],
    ["autres_chg_op", /^autres charges operationnel/],
    ["dotations", /^dot(ations?)? aux amortissements/],
    ["reprises", /^reprises? sur pertes/],
    ["prod_fin", /^produits financiers/],
    ["chg_fin", /^charges financieres/],
    ["imp_exig", /^impots exigibles/],
    ["imp_diff", /^impots differes?/],
    ["extra_prod", /^elements? extraordinaires? produits/],
    ["extra_chg", /^elements? extraordinaires? charges/],
  ],
};

/** TR entries stored as positive amounts and subtracted by the formulas. */
const TR_CHARGE_KEYS = new Set([
  "achats", "services_ext", "charges_pers", "impots_taxes", "autres_chg_op",
  "dotations", "chg_fin", "imp_exig", "extra_chg",
]);

/** Subtotal / total lines: computed by the app, never imported. */
const TOTAL_LINE = /^(total|production de l|consommations? de l|valeur ajoutee|excedent brut|resultat (operationnel|financier|ordinaire|net de|net des|extraordinaire)|caf\b|capacite d autofinancement|actifs? (non )?courants?$|passifs? (non )?courants?$|capitaux propres$)/;

export function matchKey(target: TargetSheet, label: string): string | null {
  const n = stripRoman(normalize(label));
  if (!n) return null;
  if (target !== "PASSIF" || !/^resultat net/.test(n)) {
    if (TOTAL_LINE.test(n)) return null;
  }
  for (const [key, re] of RULES[target]) {
    if (re.test(n)) return key;
  }
  return null;
}

export function detectSheetType(sheetName: string): TargetSheet | null {
  const tokens = normalize(sheetName).split(" ");
  if (tokens.includes("passif")) return "PASSIF";
  if (tokens.includes("actif")) return "ACTIF";
  if (tokens.some((t) => ["tr", "tcr", "cr", "resultat", "resultats"].includes(t))) return "TR";
  return null;
}

export function parseNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return isFinite(v) ? v : null;
  let s = String(v).replace(/[\s  ]/g, "");
  if (s === "" || s === "-" || s === "–") return null;
  const neg = /^\(.*\)$/.test(s);
  s = s.replace(/[()]/g, "");
  if (s.includes(",") && !s.includes(".")) s = s.replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = parseFloat(s);
  if (isNaN(n)) return null;
  return neg ? -n : n;
}

function yearIn(v: unknown): number | null {
  if (typeof v === "number" && Number.isInteger(v) && v > 1990 && v < 2100) return v;
  const m = String(v ?? "").match(/\b(19[9]\d|20\d{2})\b/);
  return m ? parseInt(m[1]) : null;
}

type ColKind =
  | { kind: "year"; col: number; year: number }
  | { kind: "relative"; col: number; offset: number }
  | { kind: "brut" | "amort"; col: number }
  | { kind: "net"; col: number; year: number | null }
  | { kind: "amount"; col: number };

function classifyHeader(cell: unknown, col: number): ColKind | null {
  if (cell === null || cell === undefined || cell === "") return null;
  const h = normalize(cell);
  if (/evolution|variation|%|ecart|taux/.test(h)) return null;
  if (/^brut/.test(h)) return { kind: "brut", col };
  if (/amort|provision|provo|depreciation|dep /.test(h)) return { kind: "amort", col };
  if (/^net\b/.test(h)) return { kind: "net", col, year: yearIn(cell) };
  if (h === "n") return { kind: "relative", col, offset: 0 };
  const rel = h.match(/^n (\d)$/);
  if (rel) return { kind: "relative", col, offset: -parseInt(rel[1]) };
  const y = yearIn(cell);
  if (y) return { kind: "year", col, year: y };
  if (/montant|exercice|realisation|valeur|solde/.test(h)) return { kind: "amount", col };
  return null;
}

const LABEL_HEADER = /^(libelle|designation|rubriques?|intitule|postes?|comptes?)\b/;

function findHeader(rows: unknown[][]): { row: number; labelCol: number } | null {
  const limit = Math.min(20, rows.length);
  for (let ri = 0; ri < limit; ri++) {
    const row = rows[ri] ?? [];
    for (let ci = 0; ci < row.length; ci++) {
      if (LABEL_HEADER.test(normalize(row[ci]))) return { row: ri, labelCol: ci };
    }
  }
  // No "Libellé" header: take the first row carrying year headers.
  for (let ri = 0; ri < limit; ri++) {
    const row = rows[ri] ?? [];
    const yearCols = row.map((c, ci) => (ci > 0 && yearIn(c) ? ci : -1)).filter((ci) => ci >= 0);
    if (yearCols.length > 0) return { row: ri, labelCol: Math.max(0, yearCols[0] - 1) };
  }
  return null;
}

function parseSheet(
  sheetName: string,
  ws: XLSX.WorkSheet,
  target: TargetSheet,
  fallbackYear: number | null,
): ParsedSheet | null {
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true }) as unknown[][];
  const header = findHeader(rows);
  if (!header) return null;

  // Year stated in the title lines ("EXERCICE 2025", "Exercice clos le 31/12/2025")
  let titleYear: number | null = null;
  for (let ri = 0; ri <= header.row && !titleYear; ri++) {
    for (const c of rows[ri] ?? []) {
      const y = yearIn(c);
      if (y) { titleYear = y; break; }
    }
  }
  titleYear ??= fallbackYear;

  const cols = (rows[header.row] ?? [])
    .map((c, ci) => (ci === header.labelCol ? null : classifyHeader(c, ci)))
    .filter((c): c is ColKind => c !== null);

  const valueCols: Array<{ col: number; year: number }> = [];
  let amortCol: number | null = null;

  const net = cols.find((c) => c.kind === "net") as Extract<ColKind, { kind: "net" }> | undefined;
  if (net) {
    const y = net.year ?? titleYear;
    if (y) valueCols.push({ col: net.col, year: y });
    const a = cols.find((c) => c.kind === "amort");
    if (a) amortCol = a.col;
  } else {
    for (const c of cols) {
      if (c.kind === "year") valueCols.push({ col: c.col, year: c.year });
      else if (c.kind === "relative" && titleYear) valueCols.push({ col: c.col, year: titleYear + c.offset });
    }
    if (valueCols.length === 0 && titleYear) {
      const amount = cols.find((c) => c.kind === "amount");
      if (amount) valueCols.push({ col: amount.col, year: titleYear });
    }
  }

  // Deduplicate years (keep the first column for a given year)
  const seenYears = new Set<number>();
  const uniqueCols = valueCols.filter((c) => (seenYears.has(c.year) ? false : (seenYears.add(c.year), true)));
  if (uniqueCols.length === 0) return null;

  const values: ParsedValue[] = [];
  const seen = new Set<string>();
  const amortByKey: Record<string, number> = {};
  const unmatched: string[] = [];

  for (let ri = header.row + 1; ri < rows.length; ri++) {
    const row = rows[ri] ?? [];
    const label = String(row[header.labelCol] ?? "").trim();
    if (!label) continue;
    const key = matchKey(target, label);
    if (!key) {
      const hasValue = uniqueCols.some((c) => parseNumber(row[c.col]) !== null);
      const n = stripRoman(normalize(label));
      if (hasValue && !TOTAL_LINE.test(n) && !/^(exercice|actif net)/.test(n)) unmatched.push(label);
      continue;
    }
    if (seen.has(key)) continue;
    seen.add(key);

    for (const { col, year } of uniqueCols) {
      values.push({ key, year, value: parseNumber(row[col]) });
    }
    if (amortCol !== null) {
      const a = parseNumber(row[amortCol]);
      if (a) amortByKey[key] = a;
    }
  }

  if (values.length === 0) return null;

  // TR: files often show charges as negative amounts; the app stores them positive.
  if (target === "TR") {
    const charges = values.filter((v) => TR_CHARGE_KEYS.has(v.key) && v.value);
    const negatives = charges.filter((v) => (v.value as number) < 0).length;
    if (charges.length > 0 && negatives > charges.length / 2) {
      for (const v of values) {
        if (TR_CHARGE_KEYS.has(v.key) && v.value !== null) v.value = -v.value;
      }
    }
  }

  const amorts: ParsedSheet["amorts"] = {};
  if (target === "ACTIF" && amortCol !== null) {
    const sum = (...keys: string[]) => keys.reduce((s, k) => s + (amortByKey[k] ?? 0), 0);
    const byKey = {
      imm_incorp: amortByKey.imm_incorp ?? 0,
      imm_corp: amortByKey.imm_corp ?? sum("terrains", "batiments", "autres_imm_corp"),
      stocks: amortByKey.stocks ?? 0,
      creances: amortByKey.creances ?? sum("clients", "autres_deb", "impots_ac", "autres_crean"),
    };
    amorts[uniqueCols[0].year] = byKey;
  }

  return {
    sheetName,
    target,
    years: uniqueCols.map((c) => c.year).sort(),
    values,
    amorts,
    unmatched,
  };
}

/**
 * Parse every recognisable statement of a workbook.
 * Sheets are identified by name (Actif / Passif / TR, Compte de résultat…).
 * When no sheet name is recognised, sheets are identified by their content,
 * and a single-sheet workbook falls back to `currentSheet`.
 */
export function parseWorkbook(
  wb: XLSX.WorkBook,
  currentSheet: TargetSheet | null,
  fallbackYear: number | null,
): ParsedSheet[] {
  const named = wb.SheetNames
    .map((name) => ({ name, target: detectSheetType(name) }))
    .filter((s): s is { name: string; target: TargetSheet } => s.target !== null);

  const results: ParsedSheet[] = [];
  const done = new Set<TargetSheet>();

  if (named.length > 0) {
    for (const { name, target } of named) {
      if (done.has(target)) continue;
      const parsed = parseSheet(name, wb.Sheets[name], target, fallbackYear);
      if (parsed) { results.push(parsed); done.add(target); }
    }
    return results;
  }

  for (const name of wb.SheetNames) {
    let best: ParsedSheet | null = null;
    for (const target of ["ACTIF", "PASSIF", "TR"] as TargetSheet[]) {
      if (done.has(target)) continue;
      const parsed = parseSheet(name, wb.Sheets[name], target, fallbackYear);
      const score = parsed ? new Set(parsed.values.map((v) => v.key)).size : 0;
      if (parsed && score >= 4 && score > (best ? new Set(best.values.map((v) => v.key)).size : 0)) best = parsed;
    }
    if (!best && wb.SheetNames.length === 1 && currentSheet) {
      best = parseSheet(name, wb.Sheets[name], currentSheet, fallbackYear);
    }
    if (best) { results.push(best); done.add(best.target); }
  }
  return results;
}
