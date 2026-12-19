import { useState, type ReactElement, type ReactNode } from "react";
import {
  BarChart, Bar, ReferenceLine,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import type { SheetData } from "../types";
import { val } from "../lib/ratios";
import { BILAN_COLORS, YEAR_COLORS } from "../lib/chartColors";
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

function ChartCard({ title, subtitle = "En millions de DA", legend, children, height = 240 }: { title: string; subtitle?: string; legend: Array<[string, string]>; children: ReactNode; height?: number }) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h3 className="text-[13px] font-semibold text-zinc-900">{title}</h3>
          <p className="text-[11px] text-zinc-500">{subtitle}</p>
        </div>
        <div className="flex flex-wrap justify-end gap-x-3 gap-y-1 max-w-[60%]">
          {legend.map(([label, color]) => (
            <span key={label} className="flex items-center gap-1.5 text-[11px] text-zinc-600">
              <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: color }} />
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

/** X-axis tick for the balance-sheet chart: year, with "Actif · Passif" under it. */
function BilanTick({ x = 0, y = 0, payload }: { x?: number; y?: number; payload?: { value: string } }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <text dy={12} textAnchor="middle" fontSize={11} fontWeight={600} fill="#3f3f46">{payload?.value}</text>
      <text dy={26} textAnchor="middle" fontSize={10} fill={C.axis}>Actif · Passif</text>
    </g>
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

  // Exercices compared in the charts: N (selected) and up to two earlier years with data
  const cmpYears = [...new Set([...yearsWithData.filter((y) => y < selected), selected])]
    .sort((x, y) => x - y)
    .slice(-3);
  const yearColor = (y: number) => YEAR_COLORS[YEAR_COLORS.length - cmpYears.length + cmpYears.indexOf(y)];
  const yearLegend: Array<[string, string]> = cmpYears.map((y) => [String(y), yearColor(y)]);
  const cmpSubtitle = `En millions de DA — ${cmpYears.join(" / ")}`;

  /** One category per indicator, one bar per exercice. */
  const byIndicator = (indicators: Array<[string, (y: number) => number]>) =>
    indicators.map(([name, get]) => ({
      name,
      ...Object.fromEntries(cmpYears.map((y) => [String(y), get(y) / M])),
    }));

  const revenueData = byIndicator([
    ["Chiffre d'affaires", (y) => val(tr, "ventes", y)],
    ["Valeur ajoutée", (y) => val(tr, "valeur_ajoutee", y)],
  ]);

  const sigData = byIndicator([
    ["EBE", (y) => val(tr, "ebe", y)],
    ["Résultat opérationnel", (y) => val(tr, "res_op", y)],
    ["Résultat net", (y) => val(tr, "res_net", y)],
  ]);

  const equilibre = (y: number) => {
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
    const fr = cp + pnc - anc;
    const bfr = stocks + creances - four - impP - autDette;
    return { fr, bfr, tn: fr - bfr };
  };
  const frBfrData = byIndicator([
    ["FRNG", (y) => equilibre(y).fr],
    ["BFR", (y) => equilibre(y).bfr],
    ["Trésorerie nette", (y) => equilibre(y).tn],
  ]);

  const bilanData = cmpYears.map((y) => ({
    year: String(y),
    "Actif non courant": val(actif, "total_anc", y) / M,
    "Actif courant": val(actif, "total_ac", y) / M,
    "Capitaux propres": val(passif, "total_cp", y) / M,
    "Passifs non courants": val(passif, "total_pnc", y) / M,
    "Passifs courants": val(passif, "total_pc", y) / M,
  }));

  const yearBars = (maxBarSize: number) =>
    cmpYears.map((y) => (
      <Bar key={y} dataKey={String(y)} name={String(y)} fill={yearColor(y)} isAnimationActive={false} maxBarSize={maxBarSize} />
    ));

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
        <ChartCard title="Activité" subtitle={cmpSubtitle} legend={yearLegend}>
          <BarChart data={revenueData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barGap={3} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke={C.grid} />
            <XAxis dataKey="name" {...axisProps} />
            <YAxis {...axisProps} width={48} tickFormatter={(v) => nfM.format(v).replace(",0", "")} />
            <ReferenceLine y={0} stroke="#a1a1aa" ifOverflow="extendDomain" />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(0,0,0,0.03)" }} />
            {yearBars(44)}
          </BarChart>
        </ChartCard>

        <ChartCard title="Soldes intermédiaires de gestion" subtitle={cmpSubtitle} legend={yearLegend}>
          <BarChart data={sigData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barGap={3} barCategoryGap="20%">
            <CartesianGrid vertical={false} stroke={C.grid} />
            <XAxis dataKey="name" {...axisProps} />
            <YAxis {...axisProps} width={48} tickFormatter={(v) => nfM.format(v).replace(",0", "")} />
            <ReferenceLine y={0} stroke="#a1a1aa" ifOverflow="extendDomain" />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(0,0,0,0.03)" }} />
            {yearBars(36)}
          </BarChart>
        </ChartCard>

        <ChartCard title="Équilibre financier" subtitle={cmpSubtitle} legend={yearLegend}>
          <BarChart data={frBfrData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barGap={3} barCategoryGap="20%">
            <CartesianGrid vertical={false} stroke={C.grid} />
            <XAxis dataKey="name" {...axisProps} />
            <YAxis {...axisProps} width={48} tickFormatter={(v) => nfM.format(v).replace(",0", "")} />
            <ReferenceLine y={0} stroke="#a1a1aa" ifOverflow="extendDomain" />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(0,0,0,0.03)" }} />
            {yearBars(36)}
          </BarChart>
        </ChartCard>

        <ChartCard
          title="Structure du bilan"
          subtitle="En millions de DA — pour chaque exercice : Actif (gauche), Passif (droite)"
          legend={[
            ["Actif non courant", BILAN_COLORS.actifNonCourant],
            ["Actif courant", BILAN_COLORS.actifCourant],
            ["Capitaux propres", BILAN_COLORS.capitauxPropres],
            ["Passifs non courants", BILAN_COLORS.passifNonCourant],
            ["Passifs courants", BILAN_COLORS.passifCourant],
          ]}
        >
          <BarChart data={bilanData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barGap={6} barCategoryGap="24%" stackOffset="sign">
            <CartesianGrid vertical={false} stroke={C.grid} />
            <XAxis dataKey="year" {...axisProps} height={34} tick={<BilanTick />} />
            <YAxis {...axisProps} width={48} tickFormatter={(v) => nfM.format(v).replace(",0", "")} />
            <ReferenceLine y={0} stroke="#a1a1aa" ifOverflow="extendDomain" />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(0,0,0,0.03)" }} />
            <Bar dataKey="Actif non courant" stackId="actif" fill={BILAN_COLORS.actifNonCourant} stroke="#fff" strokeWidth={1} isAnimationActive={false} maxBarSize={48} />
            <Bar dataKey="Actif courant" stackId="actif" fill={BILAN_COLORS.actifCourant} stroke="#fff" strokeWidth={1} isAnimationActive={false} maxBarSize={48} />
            <Bar dataKey="Capitaux propres" stackId="passif" fill={BILAN_COLORS.capitauxPropres} stroke="#fff" strokeWidth={1} isAnimationActive={false} maxBarSize={48} />
            <Bar dataKey="Passifs non courants" stackId="passif" fill={BILAN_COLORS.passifNonCourant} stroke="#fff" strokeWidth={1} isAnimationActive={false} maxBarSize={48} />
            <Bar dataKey="Passifs courants" stackId="passif" fill={BILAN_COLORS.passifCourant} stroke="#fff" strokeWidth={1} isAnimationActive={false} maxBarSize={48} />
          </BarChart>
        </ChartCard>
      </div>
    </div>
  );
}
