import { Fragment, useState, useEffect, useCallback } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { invokeTauri } from "../lib/tauri";
import { BILAN_COLORS } from "../lib/chartColors";
import { Card, CardHeader, Loading, Notice, Segmented } from "./ui";

// ── Types ─────────────────────────────────────────────────────────────────────

interface DetteAge {
  category: string;
  label: string;
  total: number;
  moins_1_an: number;
  plus_1_an: number;
}

interface BilanFonctionnelData {
  year: number;
  actifs_fixes: number;
  actifs_circulants: number;
  disponibilites: number;
  total_actif_bf: number;
  pct_actifs_fixes: number;
  pct_actifs_circulants: number;
  pct_disponibilites: number;
  capitaux_propres: number;
  dlmt: number;
  dct: number;
  total_passif_bf: number;
  pct_cp: number;
  pct_dlmt: number;
  pct_dct: number;
  total_cp_raw: number;
  amort_incorp: number;
  amort_corp: number;
  amort_anc: number;
  prov_stocks: number;
  prov_creances: number;
}

// ── Formatting helpers ────────────────────────────────────────────────────────

const fmt = (v: number) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(v);
const pct = (v: number) =>
  isFinite(v) ? v.toFixed(2).replace(".", ",") + " %" : "—";

const TH = "h-9 px-4 font-medium text-[11px] uppercase tracking-[0.04em] text-zinc-500";
const amountInputCls =
  "num w-full h-7 text-right px-2 rounded border border-zinc-200 bg-white hover:border-zinc-300 focus:border-accent-500 focus:ring-2 focus:ring-accent-100 focus:outline-none placeholder:text-zinc-300";

// ── Sub-component: Dettes par âge ────────────────────────────────────────────

function DettesParAge({
  year,
  dettes,
  onUpdate,
}: {
  year: number;
  dettes: DetteAge[];
  onUpdate: () => void;
}) {
  const [editing, setEditing] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);

  const handleChange = (cat: string, val: string) => {
    setEditing((p) => ({ ...p, [cat]: val }));
  };

  const handleBlur = async (cat: string, total: number) => {
    const raw = editing[cat];
    if (raw === undefined) return;
    const parsed = parseFloat(raw.replace(/[\s  ]/g, "").replace(",", "."));
    if (isNaN(parsed) || parsed < 0 || parsed > total) {
      // Reset
      setEditing((p) => { const n = { ...p }; delete n[cat]; return n; });
      return;
    }
    setSaving(cat);
    try {
      await invokeTauri("set_dette_age", { year, category: cat, moins1An: parsed });
      onUpdate();
    } finally {
      setSaving(null);
      setEditing((p) => { const n = { ...p }; delete n[cat]; return n; });
    }
  };

  const totals = dettes.reduce(
    (acc, d) => ({
      total: acc.total + d.total,
      moins_1_an: acc.moins_1_an + d.moins_1_an,
      plus_1_an: acc.plus_1_an + d.plus_1_an,
    }),
    { total: 0, moins_1_an: 0, plus_1_an: 0 }
  );

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Dettes par échéance"
        subtitle="Saisissez la part à moins d'un an de chaque poste ; le solde est classé en dettes à long et moyen terme."
      />
      <div className="overflow-x-auto">
        <table className="w-full text-[13px] border-collapse">
          <thead>
            <tr className="bg-zinc-50 border-b border-zinc-200">
              <th className={`${TH} text-left`}>Poste</th>
              <th className={`${TH} text-right w-44`}>Total</th>
              <th className={`${TH} text-right w-48`}>Moins d'un an</th>
              <th className={`${TH} text-right w-44`}>Plus d'un an</th>
            </tr>
          </thead>
          <tbody>
            {dettes.map((d) => {
              const editVal = editing[d.category];
              const isSaving = saving === d.category;
              return (
                <tr key={d.category} className="border-b border-zinc-100">
                  <td className="px-4 h-9 text-zinc-700">{d.label}</td>
                  <td className="num px-4 h-9 text-right text-zinc-700">{fmt(d.total)}</td>
                  <td className="px-2 h-9">
                    <input
                      type="text"
                      className={`${amountInputCls} ${isSaving ? "opacity-60" : ""}`}
                      value={editVal !== undefined ? editVal : fmt(d.moins_1_an)}
                      onChange={(e) => handleChange(d.category, e.target.value)}
                      onBlur={() => handleBlur(d.category, d.total)}
                      onFocus={(e) => {
                        handleChange(d.category, String(d.moins_1_an));
                        e.target.select();
                      }}
                      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                    />
                  </td>
                  <td className="num px-4 h-9 text-right text-zinc-700">{fmt(d.plus_1_an)}</td>
                </tr>
              );
            })}
            <tr className="border-t border-zinc-300 font-semibold text-zinc-900">
              <td className="px-4 h-9">Total</td>
              <td className="num px-4 h-9 text-right">{fmt(totals.total)}</td>
              <td className="num px-4 h-9 text-right">{fmt(totals.moins_1_an)}</td>
              <td className="num px-4 h-9 text-right">{fmt(totals.plus_1_an)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ── Sub-component: Journal de retraitement ───────────────────────────────────

function JournalRetraitement({
  bf,
  onUpdate,
}: {
  bf: BilanFonctionnelData;
  onUpdate: () => void;
}) {
  type EditKey = "amort_incorp" | "amort_corp" | "prov_creances" | "prov_stocks";
  const [editing, setEditing] = useState<Partial<Record<EditKey, string>>>({});
  const [saving, setSaving] = useState(false);

  const num = (raw: string) => parseFloat(raw.replace(/[\s  ]/g, "").replace(",", "."));
  const current = {
    amort_incorp:  editing.amort_incorp  !== undefined ? num(editing.amort_incorp)  : bf.amort_incorp,
    amort_corp:    editing.amort_corp    !== undefined ? num(editing.amort_corp)    : bf.amort_corp,
    prov_creances: editing.prov_creances !== undefined ? num(editing.prov_creances) : bf.prov_creances,
    prov_stocks:   editing.prov_stocks   !== undefined ? num(editing.prov_stocks)   : bf.prov_stocks,
  };

  // Map each edit key to the financial_amorts key used in the ACTIF tab
  const amortKey: Record<EditKey, string> = {
    amort_incorp:  "imm_incorp",
    amort_corp:    "imm_corp",
    prov_creances: "creances",
    prov_stocks:   "stocks",
  };

  const save = async (field: EditKey, rawVal: string) => {
    const parsed = num(rawVal);
    const value = isNaN(parsed) || parsed < 0 ? 0 : parsed;
    setSaving(true);
    try {
      await invokeTauri("set_actif_amort", { year: bf.year, amortKey: amortKey[field], amort: value });
      onUpdate();
    } finally {
      setSaving(false);
      setEditing((p) => { const n = { ...p }; delete n[field]; return n; });
    }
  };

  interface Group {
    field:         EditKey;
    debitAccount:  string;
    creditAccount: string;
    libelle:       string;
    amount:        number;
  }

  const groups: Group[] = [
    { field: "amort_incorp",  debitAccount: "28", creditAccount: "116", libelle: "Retraitement dotations aux amortissements IMMO INCOR", amount: current.amort_incorp },
    { field: "amort_corp",    debitAccount: "28", creditAccount: "116", libelle: "Retraitement dotations aux amortissements IMMO COR",   amount: current.amort_corp },
    { field: "prov_creances", debitAccount: "48", creditAccount: "116", libelle: "Retraitement Provisions sur créance",                           amount: current.prov_creances },
    { field: "prov_stocks",   debitAccount: "39", creditAccount: "116", libelle: "Retraitement des stocks",                             amount: current.prov_stocks },
  ];

  const totalDr = groups.reduce((s, g) => s + (isNaN(g.amount) ? 0 : g.amount), 0);

  // Rendered through a function (not a nested component) so the input keeps focus while typing
  const amountInput = (group: Group) => {
    const editVal = editing[group.field];
    const displayVal = editVal !== undefined ? editVal : (group.amount > 0 ? fmt(group.amount) : "");
    return (
      <input
        type="text"
        className={`${amountInputCls} ${saving ? "opacity-60" : ""}`}
        value={displayVal}
        placeholder="0"
        onChange={(e) => setEditing((p) => ({ ...p, [group.field]: e.target.value }))}
        onFocus={(e) => { setEditing((p) => ({ ...p, [group.field]: group.amount > 0 ? String(group.amount) : "" })); e.target.select(); }}
        onBlur={(e) => save(group.field, e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
        title="Cliquer pour modifier"
      />
    );
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Journal de retraitement"
        subtitle="Montants repris de l'onglet Actif ; modifiables ici."
        actions={totalDr > 0 ? <span className="text-[12px] text-pos">Équilibré</span> : undefined}
      />
      <div className="overflow-x-auto">
        <table className="w-full text-[13px] border-collapse">
          <thead>
            <tr className="bg-zinc-50 border-b border-zinc-200">
              <th className={`${TH} text-left w-20`}>Débit</th>
              <th className={`${TH} text-left w-20`}>Crédit</th>
              <th className={`${TH} text-left`}>Libellé</th>
              <th className={`${TH} text-right w-48`}>Débit</th>
              <th className={`${TH} text-right w-44`}>Crédit</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <Fragment key={g.field}>
                <tr className="border-b border-zinc-100">
                  <td className="num px-4 h-9 font-medium text-zinc-900">{g.debitAccount}</td>
                  <td className="px-4 h-9" />
                  <td className="px-4 h-9 text-zinc-700">{g.libelle}</td>
                  <td className="px-2 h-9">{amountInput(g)}</td>
                  <td className="px-4 h-9" />
                </tr>
                <tr className="border-b border-zinc-200">
                  <td className="px-4 h-9" />
                  <td className="num px-4 h-9 font-medium text-zinc-900">{g.creditAccount}</td>
                  <td className="px-4 pl-10 h-9 text-zinc-500">{g.libelle}</td>
                  <td className="px-4 h-9" />
                  <td className="num px-4 h-9 text-right text-zinc-700">
                    {!isNaN(g.amount) && g.amount > 0 ? fmt(g.amount) : <span className="text-zinc-300">—</span>}
                  </td>
                </tr>
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-zinc-50 border-t border-zinc-300 font-semibold text-zinc-900">
              <td colSpan={3} className="px-4 h-9">Total du journal</td>
              <td className="num px-4 h-9 text-right">{fmt(totalDr)}</td>
              <td className="num px-4 h-9 text-right">{fmt(totalDr)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  );
}

// ── Sub-component: Bilan Fonctionnel Table ────────────────────────────────────

function BFSide({ title, rows, total }: { title: string; rows: Array<{ label: string; value: number; pct: number }>; total: number }) {
  return (
    <table className="w-full text-[13px] border-collapse">
      <thead>
        <tr className="bg-zinc-50 border-b border-zinc-200">
          <th className={`${TH} text-left`}>{title}</th>
          <th className={`${TH} text-right`}>Montant</th>
          <th className={`${TH} text-right w-24`}>Part</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label} className="border-b border-zinc-100">
            <td className="px-4 h-10 text-zinc-700">{r.label}</td>
            <td className={`num px-4 h-10 text-right ${r.value < 0 ? "text-neg" : "text-zinc-900"}`}>{fmt(r.value)}</td>
            <td className="num px-4 h-10 text-right text-zinc-500">{pct(r.pct)}</td>
          </tr>
        ))}
        <tr className="border-t border-zinc-300 bg-zinc-50 font-semibold text-zinc-900">
          <td className="px-4 h-10">Total</td>
          <td className="num px-4 h-10 text-right">{fmt(total)}</td>
          <td className="num px-4 h-10 text-right">100 %</td>
        </tr>
      </tbody>
    </table>
  );
}

function BFTable({ bf }: { bf: BilanFonctionnelData }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 lg:divide-x divide-zinc-200">
      <BFSide
        title="Emplois"
        total={bf.total_actif_bf}
        rows={[
          { label: "Actifs fixes (brut)", value: bf.actifs_fixes, pct: bf.pct_actifs_fixes },
          { label: "Actifs circulants (brut)", value: bf.actifs_circulants, pct: bf.pct_actifs_circulants },
          { label: "Disponibilités", value: bf.disponibilites, pct: bf.pct_disponibilites },
        ]}
      />
      <BFSide
        title="Ressources"
        total={bf.total_passif_bf}
        rows={[
          { label: "Capitaux propres retraités", value: bf.capitaux_propres, pct: bf.pct_cp },
          { label: "Dettes à long et moyen terme", value: bf.dlmt, pct: bf.pct_dlmt },
          { label: "Dettes à court terme", value: bf.dct, pct: bf.pct_dct },
        ]}
      />
    </div>
  );
}

// ── Sub-component: Histogram ──────────────────────────────────────────────────

const BF_COLORS = {
  "Disponibilités": BILAN_COLORS.disponibilites,
  "Actifs circulants": BILAN_COLORS.actifCourant,
  "Actifs fixes": BILAN_COLORS.actifNonCourant,
  "DCT": BILAN_COLORS.passifCourant,
  "DLMT": BILAN_COLORS.passifNonCourant,
  "Capitaux propres": BILAN_COLORS.capitauxPropres,
};

function BFHistogram({ bf }: { bf: BilanFonctionnelData }) {
  const M = 1_000_000;
  const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

  const data = [
    {
      name: "Emplois",
      "Disponibilités": bf.disponibilites / M,
      "Actifs circulants": bf.actifs_circulants / M,
      "Actifs fixes": bf.actifs_fixes / M,
    },
    {
      name: "Ressources",
      "DCT": bf.dct / M,
      "DLMT": bf.dlmt / M,
      "Capitaux propres": bf.capitaux_propres / M,
    },
  ];

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h3 className="text-[13px] font-semibold text-zinc-900">Structure du bilan fonctionnel</h3>
          <p className="text-[11px] text-zinc-500">En millions de DA</p>
        </div>
        <div className="flex flex-wrap justify-end gap-x-3 gap-y-1 max-w-md">
          {Object.entries(BF_COLORS).map(([label, color]) => (
            <span key={label} className="flex items-center gap-1.5 text-[11px] text-zinc-600">
              <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: color }} />
              {label}
            </span>
          ))}
        </div>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap="30%">
          <CartesianGrid vertical={false} stroke="#ececec" />
          <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#52525b" }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={(v) => nf.format(v)} tick={{ fontSize: 11, fill: "#71717a" }} axisLine={false} tickLine={false} width={48} />
          <Tooltip
            formatter={(v) => [`${nf.format(Number(v ?? 0))} M DA`]}
            contentStyle={{ fontSize: 12, borderRadius: 6, border: "1px solid #e4e4e7" }}
            cursor={{ fill: "rgba(0,0,0,0.03)" }}
          />
          {Object.entries(BF_COLORS).map(([key, color]) => (
            <Bar
              key={key}
              dataKey={key}
              fill={color}
              stroke="#fff"
              strokeWidth={1}
              stackId="bilan"
              isAnimationActive={false}
              maxBarSize={120}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </Card>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

interface Props {
  companySwitchKey: number;
}

export default function BilanFonctionnel({ companySwitchKey }: Props) {
  const [years, setYears] = useState<number[]>([]);
  const [selectedYear, setSelectedYear] = useState<number>(0);
  const [dettes, setDettes] = useState<DetteAge[]>([]);
  const [bf, setBf] = useState<BilanFonctionnelData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (year: number) => {
    if (!year) return;
    setLoading(true);
    setError(null);
    try {
      const [dettesData, bfData] = await Promise.all([
        invokeTauri<DetteAge[]>("get_dettes_par_age", { year }),
        invokeTauri<BilanFonctionnelData>("get_bilan_fonctionnel", { year }),
      ]);
      setDettes(dettesData);
      setBf(bfData);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    invokeTauri<number[]>("get_years")
      .then((yrs) => {
        setYears(yrs);
        if (yrs.length > 0) {
          const y = yrs[yrs.length - 1];
          setSelectedYear(y);
          load(y);
        }
      })
      .catch((e) => setError(String(e)));
  }, [companySwitchKey, load]);

  const handleDettesUpdate = () => load(selectedYear);

  if (error) {
    return <Notice tone="error" title="Impossible de charger le bilan fonctionnel">{error}</Notice>;
  }
  if (loading && !bf) {
    return <Loading />;
  }

  return (
    <div className="space-y-5">
      {years.length > 0 && (
        <Segmented
          label="Exercice"
          options={years.map((y) => ({ value: y, label: String(y) }))}
          value={selectedYear}
          onChange={(y) => { setSelectedYear(y); load(y); }}
        />
      )}

      {bf && bf.total_cp_raw === 0 && (
        <Notice tone="warn" title={`Passif ${bf.year} non renseigné`}>
          Les dettes à long et court terme sont à zéro car aucun montant n'a été saisi au passif pour cet exercice.
          Complétez l'onglet Passif avant d'exploiter ce bilan.
        </Notice>
      )}

      {bf && (
        <Card className="overflow-hidden">
          <CardHeader title={`Bilan fonctionnel ${bf.year}`} subtitle="Emplois en valeurs brutes ; ressources après retraitement." />
          <BFTable bf={bf} />
        </Card>
      )}

      {dettes.length > 0 && (
        <DettesParAge year={selectedYear} dettes={dettes} onUpdate={handleDettesUpdate} />
      )}

      {bf && (
        <>
          <JournalRetraitement bf={bf} onUpdate={handleDettesUpdate} />
          <BFHistogram bf={bf} />
        </>
      )}

      {!bf && !loading && (
        <Card className="p-10 text-center text-[13px] text-zinc-500">
          Aucune donnée pour l'exercice {selectedYear}. Importez d'abord les états financiers.
        </Card>
      )}
    </div>
  );
}
