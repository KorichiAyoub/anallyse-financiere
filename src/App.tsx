import { useState, useEffect } from "react";
import { SheetType } from "./types";
import type { Company } from "./types";
import { useSheetData } from "./hooks/useFinancialData";
import FinancialTable from "./components/FinancialTable";
import ImportExport from "./components/ImportExport";
import LockScreen from "./components/LockScreen";
import CompanyManager from "./components/CompanyManager";
import Dashboard from "./components/Dashboard";
import RatiosFinanciers from "./components/RatiosFinanciers";
import BilanFonctionnel from "./components/BilanFonctionnel";
import { invokeTauri, isTauriRuntime } from "./lib/tauri";
import { Button, Card, CardHeader, Icon, Loading, Modal, Notice, inputCls, fmtInt, type IconName } from "./components/ui";
import "./App.css";

type AppTab = SheetType | "DASHBOARD" | "RATIOS" | "BILAN_FONC";

const TABS: Array<{ id: AppTab; label: string; icon: IconName; group: string }> = [
  { id: "DASHBOARD",  label: "Tableau de bord",    icon: "dashboard", group: "Vue d'ensemble" },
  { id: "RATIOS",     label: "Ratios financiers",  icon: "ratios",    group: "Vue d'ensemble" },
  { id: "ACTIF",      label: "Actif",              icon: "actif",     group: "Bilan" },
  { id: "PASSIF",     label: "Passif",             icon: "passif",    group: "Bilan" },
  { id: "TR",         label: "Compte de résultat", icon: "result",    group: "Résultats" },
  { id: "BILAN",      label: "Bilan financier",    icon: "balance",   group: "Résultats" },
  { id: "BILAN_FONC", label: "Bilan fonctionnel",  icon: "flow",      group: "Analyse" },
];
const GROUPS = ["Vue d'ensemble", "Bilan", "Résultats", "Analyse"];

const TAB_HINTS: Partial<Record<AppTab, string>> = {
  ACTIF: "Montants nets. Cliquez sur une cellule pour la modifier.",
  PASSIF: "Cliquez sur une cellule pour la modifier.",
  TR: "Charges saisies en valeur positive. Cliquez sur une cellule pour la modifier.",
  BILAN: "Vue consolidée de l'actif et du passif, en lecture seule.",
};

function AddYearModal({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const [year, setYear] = useState(String(new Date().getFullYear() - 1));
  const [err, setErr] = useState("");
  const submit = async () => {
    const y = parseInt(year);
    if (isNaN(y) || y < 2000 || y > 2100) { setErr("Saisissez une année entre 2000 et 2100."); return; }
    try {
      await invokeTauri("add_year", { year: y });
      onAdded();
      onClose();
    } catch (e) {
      setErr(String(e));
    }
  };
  return (
    <Modal title="Ajouter un exercice" onClose={onClose} width="max-w-xs">
      <div className="p-5 space-y-3">
        <label className="block text-[12px] font-medium text-zinc-600">
          Année
          <input
            type="number"
            className={`${inputCls} num mt-1`}
            value={year}
            onChange={e => setYear(e.target.value)}
            onKeyDown={e => e.key === "Enter" && submit()}
            autoFocus
          />
        </label>
        {err && <p className="text-[12px] text-neg">{err}</p>}
      </div>
      <div className="flex justify-end gap-2 px-5 py-3 border-t border-zinc-100 bg-zinc-50/60 rounded-b-lg">
        <Button variant="ghost" onClick={onClose}>Annuler</Button>
        <Button variant="primary" onClick={submit}>Ajouter</Button>
      </div>
    </Modal>
  );
}

// ── Amortissements & Provisions panel (shown below ACTIF table) ───────────────

interface AmortRow {
  amort_key: string;
  amort: number;
}

const AMORT_LABELS: Record<string, { label: string; account: string }> = {
  imm_incorp: { label: "Amortissements immobilisations incorporelles", account: "28" },
  imm_corp:   { label: "Amortissements immobilisations corporelles", account: "28" },
  stocks:     { label: "Pertes de valeur sur stocks", account: "39" },
  creances:   { label: "Pertes de valeur sur créances", account: "49" },
};
const AMORT_KEYS = ["imm_incorp", "imm_corp", "stocks", "creances"] as const;

function AmortPanel({ years }: { years: number[] }) {
  // map: year -> amort_key -> value
  const [amorts, setAmorts] = useState<Record<number, Record<string, number>>>({});
  const [editing, setEditing] = useState<Record<string, string>>({});
  const tauriMode = isTauriRuntime();

  useEffect(() => {
    if (!tauriMode) return;
    (async () => {
      const next: Record<number, Record<string, number>> = {};
      for (const y of years) {
        const rows = await invokeTauri<AmortRow[]>("get_actif_amorts", { year: y });
        next[y] = Object.fromEntries(rows.map(r => [r.amort_key, r.amort]));
      }
      setAmorts(next);
    })();
  }, [years, tauriMode]);

  const cellKey = (k: string, y: number) => `${k}-${y}`;

  const handleFocus = (k: string, y: number) => {
    const cur = amorts[y]?.[k] ?? 0;
    setEditing(p => ({ ...p, [cellKey(k, y)]: cur === 0 ? "" : String(cur) }));
  };

  const handleChange = (k: string, y: number, val: string) => {
    setEditing(p => ({ ...p, [cellKey(k, y)]: val }));
  };

  const handleBlur = async (k: string, y: number) => {
    const raw = editing[cellKey(k, y)];
    if (raw === undefined) return;
    const parsed = parseFloat(raw.replace(/[\s\u00a0\u202f]/g, "").replace(",", "."));
    const value = isNaN(parsed) || parsed < 0 ? 0 : parsed;
    setEditing(p => { const n = { ...p }; delete n[cellKey(k, y)]; return n; });
    setAmorts(p => ({ ...p, [y]: { ...(p[y] ?? {}), [k]: value } }));
    if (tauriMode) {
      await invokeTauri("set_actif_amort", { year: y, amortKey: k, amort: value });
    }
  };

  const show = (v: number) => v === 0 ? "" : fmtInt(v);

  return (
    <Card>
      <CardHeader
        title="Amortissements et pertes de valeur cumulés"
        subtitle="Colonne « Amort. / Prov. » du bilan comptable. Alimente le journal de retraitement du bilan fonctionnel."
      />
      <div className="overflow-x-auto">
        <table className="w-full text-[13px] border-collapse">
          <thead>
            <tr className="bg-zinc-50 border-b border-zinc-200 text-[11px] uppercase tracking-[0.04em] text-zinc-500">
              <th className="text-left px-4 h-9 font-medium w-14">Cpte</th>
              <th className="text-left px-4 h-9 font-medium">Poste</th>
              {years.map(y => (
                <th key={y} className="num text-right px-4 h-9 font-medium w-40">{y}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {AMORT_KEYS.map(k => (
              <tr key={k} className="border-b border-zinc-100">
                <td className="num px-4 h-9 text-zinc-400">{AMORT_LABELS[k].account}</td>
                <td className="px-4 h-9 text-zinc-700">{AMORT_LABELS[k].label}</td>
                {years.map(y => {
                  const ck = cellKey(k, y);
                  const isEditing = editing[ck] !== undefined;
                  const cur = amorts[y]?.[k] ?? 0;
                  return (
                    <td key={y} className="px-2 h-9">
                      {tauriMode ? (
                        <input
                          type="text"
                          className="num w-full h-7 text-right px-2 rounded border border-transparent bg-transparent hover:border-zinc-200 focus:bg-white focus:border-accent-500 focus:ring-2 focus:ring-accent-100 focus:outline-none placeholder:text-zinc-300"
                          value={isEditing ? editing[ck] : show(cur)}
                          placeholder="—"
                          onFocus={() => handleFocus(k, y)}
                          onChange={e => handleChange(k, y, e.target.value)}
                          onBlur={() => handleBlur(k, y)}
                          onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                        />
                      ) : (
                        <span className="num block text-right px-2 text-zinc-600">{show(cur) || "—"}</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr className="border-t border-zinc-300 font-semibold text-zinc-900">
              <td />
              <td className="px-4 h-9">Total</td>
              {years.map(y => {
                const total = AMORT_KEYS.reduce((s, k) => s + (amorts[y]?.[k] ?? 0), 0);
                return (
                  <td key={y} className="num px-4 h-9 text-right">{total ? fmtInt(total) : <span className="text-zinc-300">—</span>}</td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function SheetView({ sheet, onCompanySwitch }: { sheet: SheetType; onCompanySwitch: number }) {
  const { data, loading, error, refresh, updateValue } = useSheetData(sheet);
  const [showAddYear, setShowAddYear] = useState(false);
  const tauriMode = isTauriRuntime();

  // Refresh when company changes
  useEffect(() => { refresh(); }, [onCompanySwitch]);

  if (loading && !data) return <Loading />;
  if (error) return <Notice tone="error" title="Impossible de charger les données">{error}</Notice>;
  if (!data) return null;

  const isReadOnly = sheet === "BILAN" || !tauriMode;

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden">
        <div className="flex items-start justify-between flex-wrap gap-3 px-4 py-3 border-b border-zinc-200">
          <ImportExport sheet={sheet} data={data} onImportDone={refresh} />
          {tauriMode && !isReadOnly && (
            <Button icon="plus" variant="ghost" onClick={() => setShowAddYear(true)}>
              Exercice
            </Button>
          )}
        </div>
        <FinancialTable data={data} sheet={sheet} onUpdate={updateValue} readOnly={isReadOnly} />
      </Card>
      {sheet === "ACTIF" && <AmortPanel years={data.years} />}
      {showAddYear && <AddYearModal onClose={() => setShowAddYear(false)} onAdded={refresh} />}
    </div>
  );
}

function App() {
  const [unlocked, setUnlocked] = useState(false);
  const [hasPin, setHasPin] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>("DASHBOARD");
  const [showCompanyMgr, setShowCompanyMgr] = useState(false);
  const [activeCompany, setActiveCompany] = useState<Company | null>(null);
  const [companySwitchKey, setCompanySwitchKey] = useState(0);
  const tauriMode = isTauriRuntime();

  useEffect(() => {
    if (!tauriMode) {
      setAuthChecked(true);
      setUnlocked(true);
      return;
    }
    (async () => {
      try {
        const pinExists = await invokeTauri<boolean>("has_pin");
        setHasPin(pinExists);
        if (!pinExists) setUnlocked(true);
        const company = await invokeTauri<Company | null>("get_active_company");
        setActiveCompany(company);
      } catch {
        setUnlocked(true);
      } finally {
        setAuthChecked(true);
      }
    })();
  }, []);

  const handleCompanySwitch = (c: Company) => {
    setActiveCompany(c);
    setCompanySwitchKey((k) => k + 1);
    setShowCompanyMgr(false);
  };

  if (!authChecked) return null;

  if (!unlocked) {
    return (
      <LockScreen
        hasPin={hasPin}
        onUnlock={() => setUnlocked(true)}
      />
    );
  }

  const current = TABS.find((t) => t.id === activeTab)!;
  const companyName = activeCompany?.name ?? "Mon entreprise";

  return (
    <div className="h-screen flex overflow-hidden bg-[#fafaf9] text-zinc-900">
      {/* ── Sidebar ─────────────────────────────────────────────────── */}
      <aside className="w-60 shrink-0 flex flex-col border-r border-zinc-200 bg-[#f4f4f2]">
        <div className="h-14 flex items-center gap-2.5 px-4 border-b border-zinc-200">
          <div className="h-7 w-7 rounded-md bg-accent-700 text-white flex items-center justify-center text-[11px] font-semibold tracking-wide">
            AF
          </div>
          <div className="min-w-0 leading-tight">
            <p className="text-[13px] font-semibold text-zinc-900 truncate">Analyse financière</p>
            <p className="text-[11px] text-zinc-500 truncate">Référentiel SCF</p>
          </div>
        </div>

        <div className="px-3 pt-3">
          {tauriMode ? (
            <button
              onClick={() => setShowCompanyMgr(true)}
              className="w-full flex items-center gap-2.5 rounded-md border border-zinc-200 bg-white px-2.5 h-10 text-left hover:border-zinc-300 transition-colors"
            >
              <Icon name="building" className="text-zinc-500" />
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-medium text-zinc-900 truncate leading-tight">{companyName}</p>
                <p className="text-[11px] text-zinc-500 truncate leading-tight">Entreprise active</p>
              </div>
              <Icon name="swap" size={14} className="text-zinc-400" />
            </button>
          ) : (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2">
              <p className="text-[12px] font-medium text-amber-900">Mode démonstration</p>
              <p className="text-[11px] text-amber-800/80">Données fictives, lecture seule</p>
            </div>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-2">
          {GROUPS.map((group) => (
            <div key={group} className="pt-3">
              <p className="px-2 pb-1 text-[11px] font-medium text-zinc-400">{group}</p>
              {TABS.filter((t) => t.group === group).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`w-full flex items-center gap-2.5 h-8 px-2 rounded-md text-[13px] transition-colors ${
                      active
                        ? "bg-white text-zinc-900 font-medium shadow-[0_0_0_1px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)]"
                        : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/50"
                    }`}
                  >
                    <Icon name={tab.icon} className={active ? "text-accent-600" : "text-zinc-400"} />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="px-4 py-3 border-t border-zinc-200 text-[11px] text-zinc-400">
          Montants en dinars algériens (DA)
        </div>
      </aside>

      {/* ── Main area ───────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-14 shrink-0 flex items-center justify-between gap-4 px-6 border-b border-zinc-200 bg-white">
          <div className="min-w-0 flex items-baseline gap-2">
            <span className="text-[13px] text-zinc-400 truncate">{companyName}</span>
            <span className="text-zinc-300">/</span>
            <h1 className="text-[15px] font-semibold text-zinc-900 truncate">{current.label}</h1>
          </div>
          {TAB_HINTS[activeTab] && (
            <p className="hidden lg:block text-[12px] text-zinc-500 truncate">{TAB_HINTS[activeTab]}</p>
          )}
        </header>

        <main className="flex-1 overflow-auto">
          <div className="p-6 max-w-[1500px]">
            {(activeTab === "DASHBOARD" || activeTab === "RATIOS") ? (
              <DashboardWrapper activeTab={activeTab} companySwitchKey={companySwitchKey} />
            ) : activeTab === "BILAN_FONC" ? (
              <BilanFonctionnel key={companySwitchKey} companySwitchKey={companySwitchKey} />
            ) : (
              <SheetView key={`${activeTab}-${companySwitchKey}`} sheet={activeTab as SheetType} onCompanySwitch={companySwitchKey} />
            )}
          </div>
        </main>
      </div>

      {showCompanyMgr && (
        <CompanyManager
          active={activeCompany}
          onSwitch={handleCompanySwitch}
          onClose={() => setShowCompanyMgr(false)}
        />
      )}
    </div>
  );
}

function DashboardWrapper({ activeTab, companySwitchKey }: { activeTab: AppTab; companySwitchKey: number }) {
  const actifHook = useSheetData("ACTIF");
  const passifHook = useSheetData("PASSIF");
  const trHook = useSheetData("TR");

  useEffect(() => {
    actifHook.refresh();
    passifHook.refresh();
    trHook.refresh();
  }, [companySwitchKey]);

  const loading = actifHook.loading || passifHook.loading || trHook.loading;
  const error = actifHook.error || passifHook.error || trHook.error;

  if (loading && !(actifHook.data && passifHook.data && trHook.data)) return <Loading label="Chargement des données…" />;
  if (error) return <Notice tone="error" title="Impossible de charger les données">{error}</Notice>;
  if (!actifHook.data || !passifHook.data || !trHook.data) return null;

  return (
    <div>
      {activeTab === "DASHBOARD" && (
        <Dashboard actif={actifHook.data} passif={passifHook.data} tr={trHook.data} />
      )}
      {activeTab === "RATIOS" && (
        <RatiosFinanciers actif={actifHook.data} passif={passifHook.data} tr={trHook.data} />
      )}
    </div>
  );
}

export default App;

