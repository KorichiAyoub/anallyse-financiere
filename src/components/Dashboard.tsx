import { useState, type ReactElement, type ReactNode } from "react";
import {
  BarChart, Bar, LineChart, Line, ReferenceLine,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import type { SheetData } from "../types";
import { val } from "../lib/ratios";
import { Card, Segmented, Notice } from "./ui";

interface Props {
  actif: SheetData;
  passif: SheetData;
  tr: SheetData;
}

const M = 1_000_000;
const nfM = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nfPct = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const C = {
  ink: "#23527c",
  steel: "#8fb0cc",
  ochre: "#c18a2b",
  sage: "#5b8a72",
  slate: "#52525b",
  grid: "#ececec",
  axis: "#71717a",
};

const axisProps = {
  tick: { fontSize: 11, fill: C.axis },
  axisLine: false,
  tickLine: false,
} as const;

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-zinc-200 bg-white px-3 py-2 text-[12px] shadow-[0_4px_16px_-4px_rgba(0,0,0,0.12)]">
      <p className="font-semibold text-zinc-900 mb-1">{label}</p>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center justify-between gap-6">
          <span className="flex items-center gap-1.5 text-zinc-600">
            <span className="h-2 w-2 rounded-[2px]" style={{ background: p.color }} />
            {p.name}
          </span>
          <span className="num font-medium text-zinc-900">{nfM.format(p.value)} M DA</span>
        </div>
      ))}
    </div>
  );
}

function ChartCard({ title, legend, children, height = 240 }: { title: string; legend: Array<[string, string]>; children: ReactNode; height?: number }) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h3 className="text-[13px] font-semibold text-zinc-900">{title}</h3>
          <p className="text-[11px] text-zinc-500">En millions de DA</p>
        </div>
        <div className="flex flex-wrap justify-end gap-x-3 gap-y-1">
          {legend.map(([label, color]) => (
            <span key={label} className="flex items-center gap-1.5 text-[11px] text-zinc-600">
              <span className="h-2 w-2 rounded-[2px]" style={{ background: color }} />
              {label}
            </span>
          ))}
        </div>
      </div>
      <ResponsiveContainer width="100%" height={height}>
        {children as ReactElement}
      </ResponsiveContainer>
    </Card>
  );
}

function Kpi({ label, value, prev, prevYear, invert = false }: { label: string; value: number; prev: number | null; prevYear?: number; invert?: boolean }) {
  let delta: ReactNode = <span className="text-zinc-400">—</span>;
  if (prev !== null && prev !== 0 && prevYear) {
    const d = ((value - prev) / Math.abs(prev)) * 100;
    const up = d >= 0;
    const good = invert ? !up : up;
    delta = (
      <span className={good ? "text-pos" : "text-neg"}>
        {up ? "+" : "−"}{nfPct.format(Math.abs(d))} % <span className="text-zinc-400">vs {prevYear}</span>
      </span>
    );
  }
  return (
    <div className="px-5 py-4 min-w-0">
      <p className="text-[12px] text-zinc-500 truncate">{label}</p>
      <p className={`num mt-1 text-[20px] font-semibold tracking-tight ${value < 0 ? "text-neg" : "text-zinc-900"}`}>
        {nfM.format(value / M)}
        <span className="ml-1 text-[12px] font-normal text-zinc-500">M DA</span>
      </p>
      <p className="num mt-0.5 text-[11px]">{delta}</p>
    </div>
  );
}

export default function Dashboard({ actif, passif, tr }: Props) {
  const years = actif.years;

  const hasData = (y: number) =>
    val(tr, "ventes", y) !== 0 || val(actif, "total_actif", y) !== 0 || val(passif, "total_passif", y) !== 0;
  const yearsWithData = years.filter(hasData);
  const defaultYear = yearsWithData[yearsWithData.length - 1] ?? years[years.length - 1];
  const [year, setYear] = useState<number>(defaultYear);
  const selected = years.includes(year) ? year : defaultYear;
  const idx = years.indexOf(selected);
  const prevYear = idx > 0 ? years[idx - 1] : undefined;

  if (!years.length) {
    return <Notice title="Aucun exercice">Ajoutez un exercice ou importez un fichier Excel depuis l'onglet Actif.</Notice>;
  }

  const chartYears = yearsWithData.length ? yearsWithData : years;

  const revenueData = chartYears.map((y) => ({
    year: String(y),
    "Chiffre d'affaires": val(tr, "ventes", y) / M,
    "Valeur ajoutée": val(tr, "valeur_ajoutee", y) / M,
  }));

  const resultatData = chartYears.map((y) => ({
    year: String(y),
    "EBE": val(tr, "ebe", y) / M,
    "Résultat opérationnel": val(tr, "res_op", y) / M,
    "Résultat net": val(tr, "res_net", y) / M,
  }));

  const bilanData = chartYears.map((y) => ({
    year: String(y),
    "Actif non courant": val(actif, "total_anc", y) / M,
    "Actif courant": val(actif, "total_ac", y) / M,
  }));

  const frBfrData = chartYears.map((y) => {
    const anc = val(actif, "total_anc", y);
    const ac = val(actif, "total_ac", y);
    const stocks = val(actif, "stocks", y);
    const tres = val(actif, "tres_actif", y) + val(actif, "placements", y);
    const cp = val(passif, "total_cp", y);
    const pnc = val(passif, "total_pnc", y);
    const four = val(passif, "fournisseurs", y);
    const impP = val(passif, "impots_pc", y);
    const autDette = val(passif, "autres_dettes_c", y);
    const creances = ac - stocks - tres;
    const fr = (cp + pnc - anc) / M;
    const bfr = (stocks + creances - four - impP - autDette) / M;
    return { year: String(y), "FRNG": fr, "BFR": bfr, "Trésorerie nette": fr - bfr };
  });

  const k = (sheet: SheetData, key: string) => ({
    value: val(sheet, key, selected),
    prev: prevYear ? val(sheet, key, prevYear) : null,
    prevYear,
  });

  const kpis: Array<{ label: string; invert?: boolean } & ReturnType<typeof k>> = [
    { label: "Chiffre d'affaires", ...k(tr, "ventes") },
    { label: "Valeur ajoutée", ...k(tr, "valeur_ajoutee") },
    { label: "EBE", ...k(tr, "ebe") },
    { label: "Résultat net", ...k(tr, "res_net") },
    { label: "Total bilan", ...k(actif, "total_actif") },
    { label: "Capitaux propres", ...k(passif, "total_cp") },
  ];

  const missingTr = val(tr, "ventes", selected) === 0 && val(tr, "production", selected) === 0;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <Segmented
          label="Exercice"
          options={years.map((y) => ({ value: y, label: String(y) }))}
          value={selected}
          onChange={setYear}
        />
      </div>

      {missingTr && (
        <Notice tone="warn" title={`Compte de résultat ${selected} vide`}>
          Les indicateurs d'activité sont à zéro pour cet exercice. Importez ou saisissez le compte de résultat.
        </Notice>
      )}

      <Card className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 divide-x divide-zinc-100 [&>*:nth-child(n+4)]:border-t [&>*:nth-child(n+4)]:border-zinc-100 xl:[&>*:nth-child(n+4)]:border-t-0">
        {kpis.map((kp) => <Kpi key={kp.label} {...kp} />)}
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <ChartCard title="Activité" legend={[["Chiffre d'affaires", C.ink], ["Valeur ajoutée", C.steel]]}>
          <BarChart data={revenueData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barGap={4} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke={C.grid} />
            <XAxis dataKey="year" {...axisProps} />
            <YAxis {...axisProps} width={48} tickFormatter={(v) => nfM.format(v).replace(",0", "")} />
            <ReferenceLine y={0} stroke="#d4d4d8" />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(0,0,0,0.03)" }} />
            <Bar dataKey="Chiffre d'affaires" fill={C.ink} isAnimationActive={false} maxBarSize={36} />
            <Bar dataKey="Valeur ajoutée" fill={C.steel} isAnimationActive={false} maxBarSize={36} />
          </BarChart>
        </ChartCard>

        <ChartCard title="Soldes intermédiaires de gestion" legend={[["EBE", C.ink], ["Résultat opérationnel", C.steel], ["Résultat net", C.ochre]]}>
          <LineChart data={resultatData} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={C.grid} />
            <XAxis dataKey="year" {...axisProps} padding={{ left: 16, right: 16 }} />
            <YAxis {...axisProps} width={48} tickFormatter={(v) => nfM.format(v).replace(",0", "")} />
            <ReferenceLine y={0} stroke="#d4d4d8" />
            <Tooltip content={<ChartTooltip />} />
            <Line type="linear" dataKey="EBE" stroke={C.ink} strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: C.ink }} isAnimationActive={false} />
            <Line type="linear" dataKey="Résultat opérationnel" stroke={C.steel} strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: C.steel }} isAnimationActive={false} />
            <Line type="linear" dataKey="Résultat net" stroke={C.ochre} strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: C.ochre }} isAnimationActive={false} />
          </LineChart>
        </ChartCard>

        <ChartCard title="Équilibre financier" legend={[["FRNG", C.ink], ["BFR", C.steel], ["Trésorerie nette", C.sage]]}>
          <BarChart data={frBfrData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barGap={4} barCategoryGap="24%">
            <CartesianGrid vertical={false} stroke={C.grid} />
            <XAxis dataKey="year" {...axisProps} />
            <YAxis {...axisProps} width={48} tickFormatter={(v) => nfM.format(v).replace(",0", "")} />
            <ReferenceLine y={0} stroke="#a1a1aa" />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(0,0,0,0.03)" }} />
            <Bar dataKey="FRNG" fill={C.ink} isAnimationActive={false} maxBarSize={30} />
            <Bar dataKey="BFR" fill={C.steel} isAnimationActive={false} maxBarSize={30} />
            <Bar dataKey="Trésorerie nette" fill={C.sage} isAnimationActive={false} maxBarSize={30} />
          </BarChart>
        </ChartCard>

        <ChartCard title="Structure de l'actif" legend={[["Actif non courant", C.ink], ["Actif courant", C.steel]]}>
          <BarChart data={bilanData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap="36%">
            <CartesianGrid vertical={false} stroke={C.grid} />
            <XAxis dataKey="year" {...axisProps} />
            <YAxis {...axisProps} width={48} tickFormatter={(v) => nfM.format(v).replace(",0", "")} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(0,0,0,0.03)" }} />
            <Bar dataKey="Actif non courant" stackId="a" fill={C.ink} isAnimationActive={false} maxBarSize={44} />
            <Bar dataKey="Actif courant" stackId="a" fill={C.steel} isAnimationActive={false} maxBarSize={44} />
          </BarChart>
        </ChartCard>
      </div>
    </div>
  );
}
