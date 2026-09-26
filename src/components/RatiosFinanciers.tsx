import type { SheetData } from "../types";
import { computeRatios, type Ratios } from "../lib/ratios";
import { Card, CardHeader } from "./ui";

interface Props {
  actif: SheetData;
  passif: SheetData;
  tr: SheetData;
}

// ── Formatting helpers ────────────────────────────────────────────────────────

const fmtPct  = (n: number) => isFinite(n) ? `${n.toFixed(2).replace(".", ",")} %` : "N/A";
const fmtDA   = (n: number) => isFinite(n)
  ? new Intl.NumberFormat("fr-DZ", { maximumFractionDigits: 0 }).format(Math.round(n)) + " DA"
  : "N/A";
const fmtNum  = (n: number, dec = 3) => isFinite(n) ? n.toFixed(dec).replace(".", ",") : "N/A";
const fmtDays = (n: number) => isFinite(n) ? `${Math.round(n)} j` : "N/A";

type Status = "good" | "warning" | "bad" | "neutral";

const STATUS: Record<Status, { dot: string; label: string }> = {
  good:    { dot: "bg-pos",     label: "Satisfaisant" },
  warning: { dot: "bg-warn",    label: "À surveiller" },
  bad:     { dot: "bg-neg",     label: "Insuffisant" },
  neutral: { dot: "bg-zinc-300", label: "Sans norme" },
};

// ── Row type ──────────────────────────────────────────────────────────────────

interface RatioRow {
  name: string;
  formula: string;
  value: string;
  norme: string;
  status: Status;
  note?: string;
}

// ── Section ───────────────────────────────────────────────────────────────────

interface Section {
  title: string;
  rows: RatioRow[];
}

function buildSections(r: Ratios): Section[] {
  return [
    // ── 1. RATIOS DE STRUCTURE ──────────────────────────────────────────────
    {
      title: "Ratios de structure",
      rows: [
        {
          name: "Financement des immobilisations",
          formula: "(CP + PNC) / ANC",
          value: fmtNum(r.structure.financementImmob, 3),
          norme: "> 1",
          status: r.structure.financementImmob > 1 ? "good" : "bad",
          note: "Les ressources stables doivent financer les actifs LT",
        },
        {
          name: "Immobilisation de l'actif",
          formula: "ANC / Total Actif",
          value: fmtPct(r.structure.immobilisationActif),
          norme: "Sectoriel",
          status: "neutral",
          note: "Part des actifs immobilisés dans l'actif total",
        },
        {
          name: "Liquidité de l'actif",
          formula: "AC / Total Actif",
          value: fmtPct(r.structure.liquiditeActif),
          norme: "Sectoriel",
          status: "neutral",
          note: "Vision inverse du ratio d'immobilisation",
        },
      ],
    },

    // ── 2. RENDEMENT / RENTABILITÉ / MARGE ──────────────────────────────────
    {
      title: "Rendement, rentabilité et marge",
      rows: [
        {
          name: "Marge brute d'exploitation (EBE / CA)",
          formula: "EBE / Chiffre d'Affaires",
          value: fmtPct(r.rentabilite.margeBruteExpl),
          norme: "> 10 %",
          status: r.rentabilite.margeBruteExpl > 10 ? "good"
                : r.rentabilite.margeBruteExpl > 0  ? "warning" : "bad",
          note: "Rentabilité brute de l'exploitation",
        },
        {
          name: "Marge opérationnelle (ROS)",
          formula: "Résultat opérationnel / CA",
          value: fmtPct(r.rentabilite.margeOperationnelle),
          norme: "> 5 %",
          status: r.rentabilite.margeOperationnelle > 5 ? "good"
                : r.rentabilite.margeOperationnelle > 0 ? "warning" : "bad",
          note: "Rentabilité économique de l'exploitation",
        },
        {
          name: "Marge nette",
          formula: "Résultat net / CA",
          value: fmtPct(r.rentabilite.margeNette),
          norme: "> 5 %",
          status: r.rentabilite.margeNette > 5 ? "good"
                : r.rentabilite.margeNette > 0 ? "warning" : "bad",
          note: "Rentabilité nette de l'établissement",
        },
        {
          name: "Taux de Valeur Ajoutée",
          formula: "VA / Production de l'exercice",
          value: fmtPct(r.rentabilite.tauxVA),
          norme: "> 40 %",
          status: r.rentabilite.tauxVA > 40 ? "good"
                : r.rentabilite.tauxVA > 20 ? "warning" : "bad",
        },
        {
          name: "Productivité du capital",
          formula: "VA / Total Bilan",
          value: fmtNum(r.rentabilite.productiviteCapital, 3),
          norme: "Sectoriel",
          status: "neutral",
        },
        {
          name: "Rémunération du travail",
          formula: "Charges de personnel / VA",
          value: fmtPct(r.rentabilite.remunerationTravail),
          norme: "< 70 %",
          status: r.rentabilite.remunerationTravail < 70 ? "good"
                : r.rentabilite.remunerationTravail < 85 ? "warning" : "bad",
          note: "Part de la valeur ajoutée attribuée aux employés",
        },
        {
          name: "ROE — Rendement des capitaux propres",
          formula: "Résultat net / Capitaux propres",
          value: fmtPct(r.rentabilite.roe),
          norme: "> 10 %",
          status: r.rentabilite.roe > 10 ? "good"
                : r.rentabilite.roe > 0  ? "warning" : "bad",
          note: "Rentabilité des capitaux apportés",
        },
        {
          name: "ROA — Rentabilité économique",
          formula: "Résultat net / Total Actif",
          value: fmtPct(r.rentabilite.roa),
          norme: "> 5 %",
          status: r.rentabilite.roa > 5 ? "good"
                : r.rentabilite.roa > 0 ? "warning" : "bad",
          note: "Rentabilité des moyens utilisés",
        },
        {
          name: "Rentabilité de l'activité",
          formula: "CAF / Chiffre d'Affaires",
          value: fmtPct(r.rentabilite.rentabiliteActivite),
          norme: "> 5 %",
          status: r.rentabilite.rentabiliteActivite > 5 ? "good"
                : r.rentabilite.rentabiliteActivite > 0 ? "warning" : "bad",
          note: "CAF = Résultat net + Dotations aux amortissements et provisions",
        },
      ],
    },

    // ── 3. ÉQUILIBRE FINANCIER ──────────────────────────────────────────────
    {
      title: "Équilibre financier — FRNG / BFR / Trésorerie nette",
      rows: [
        {
          name: "Fonds de Roulement Net Global (FRNG)",
          formula: "(CP + PNC) − ANC",
          value: fmtDA(r.equilibre.fr),
          norme: "> 0",
          status: r.equilibre.fr > 0 ? "good" : "bad",
          note: "Excédent de capitaux stables par rapport aux emplois durables",
        },
        {
          name: "Besoin en Fonds de Roulement (BFR)",
          formula: "Stocks + Créances − Dettes CT exploitation",
          value: fmtDA(r.equilibre.bfr),
          norme: "< FRNG",
          status: r.equilibre.bfr < r.equilibre.fr ? "good"
                : r.equilibre.bfr < 0 ? "good" : "warning",
          note: "BFR = BFRE + BFRHE",
        },
        {
          name: "Trésorerie Nette (TN)",
          formula: "FRNG − BFR",
          value: fmtDA(r.equilibre.tn),
          norme: "> 0",
          status: r.equilibre.tn > 0 ? "good" : "bad",
          note: "Positive : capitaux permanents financent l'actif circulant de tréso",
        },
      ],
    },

    // ── 4. SOLVABILITÉ / LIQUIDITÉ / ENDETTEMENT ───────────────────────────
    {
      title: "Solvabilité, liquidité et endettement",
      rows: [
        {
          name: "Autonomie financière",
          formula: "Capitaux propres / Total Bilan",
          value: fmtPct(r.solvabilite.autonomieFinanciere),
          norme: "> 20 %",
          status: r.solvabilite.autonomieFinanciere > 30 ? "good"
                : r.solvabilite.autonomieFinanciere > 20 ? "warning" : "bad",
          note: "Part des financements propres ; correct à partir de 20 %",
        },
        {
          name: "Capacité de remboursement",
          formula: "Dette nette / EBE",
          value: fmtNum(r.solvabilite.capaciteRemboursement, 2),
          norme: "< 3",
          status: r.solvabilite.capaciteRemboursement < 3 ? "good"
                : r.solvabilite.capaciteRemboursement < 5 ? "warning" : "bad",
          note: "Dette nette = Emprunts + Tréso passif − Tréso active",
        },
        {
          name: "Endettement net (Net Gearing)",
          formula: "Dette nette / Capitaux propres",
          value: fmtNum(r.solvabilite.endettementNet, 2),
          norme: "< 1",
          status: r.solvabilite.endettementNet < 1 ? "good"
                : r.solvabilite.endettementNet < 2 ? "warning" : "bad",
        },
        {
          name: "Endettement brut (Gross Gearing)",
          formula: "(PNC + PC) / Capitaux propres",
          value: fmtNum(r.solvabilite.endettementBrut, 2),
          norme: "< 1",
          status: r.solvabilite.endettementBrut < 1 ? "good"
                : r.solvabilite.endettementBrut < 2 ? "warning" : "bad",
          note: "Estimation du niveau d'endettement",
        },
        {
          name: "Indépendance financière à long terme",
          formula: "Capitaux propres / Capitaux stables",
          value: fmtPct(r.solvabilite.independanceLT),
          norme: "> 50 %",
          status: r.solvabilite.independanceLT > 50 ? "good"
                : r.solvabilite.independanceLT > 30 ? "warning" : "bad",
          note: "Capitaux stables = CP + PNC",
        },
        {
          name: "Indépendance financière",
          formula: "Capitaux propres / Emprunts",
          value: fmtNum(r.solvabilite.independanceFinanciere, 2),
          norme: "> 1",
          status: r.solvabilite.independanceFinanciere > 1 ? "good"
                : r.solvabilite.independanceFinanciere > 0.5 ? "warning" : "bad",
        },
        {
          name: "Liquidité générale",
          formula: "Actif Courant / Passif Courant",
          value: fmtNum(r.solvabilite.liquiditeGenerale, 3),
          norme: "> 1",
          status: r.solvabilite.liquiditeGenerale > 1.5 ? "good"
                : r.solvabilite.liquiditeGenerale > 1   ? "warning" : "bad",
          note: "Capacité à régler ses dettes à CT ; > 1 : entreprise solvable",
        },
        {
          name: "Liquidité réduite",
          formula: "(AC − Stocks) / Passif Courant",
          value: fmtNum(r.solvabilite.liquiditeReduite, 3),
          norme: "> 0.8",
          status: r.solvabilite.liquiditeReduite > 1   ? "good"
                : r.solvabilite.liquiditeReduite > 0.8 ? "warning" : "bad",
        },
      ],
    },

    // ── 5. RATIOS DE ROTATION ───────────────────────────────────────────────
    {
      title: "Ratios de rotation",
      rows: [
        {
          name: "Délai moyen des encaissements clients",
          formula: "Clients × 360 / CA",
          value: fmtDays(r.rotation.delaiClients),
          norme: "< 60 j",
          status: r.rotation.delaiClients < 45 ? "good"
                : r.rotation.delaiClients < 60 ? "warning" : "bad",
          note: "Délai moyen de paiement accordé aux clients",
        },
        {
          name: "Délai moyen des règlements fournisseurs",
          formula: "Fournisseurs × 360 / Achats",
          value: fmtDays(r.rotation.delaiFournisseurs),
          norme: "30–90 j",
          status: r.rotation.delaiFournisseurs > 30 && r.rotation.delaiFournisseurs < 90 ? "good"
                : r.rotation.delaiFournisseurs < 120 ? "warning" : "bad",
          note: "Délai moyen de paiement des fournisseurs",
        },
        {
          name: "Rotation du BFR",
          formula: "BFR × 360 / CA",
          value: fmtDays(r.rotation.rotationBFR),
          norme: "< 60 j",
          status: r.rotation.rotationBFR < 60 ? "good"
                : r.rotation.rotationBFR < 90 ? "warning" : "bad",
          note: "Fonds mobilisés par le cycle d'exploitation",
        },
      ],
    },
  ];
}

// ── Section table (one column per exercice) ───────────────────────────────────

function SectionTable({ title, years, perYear }: { title: string; years: number[]; perYear: RatioRow[][] }) {
  const rows = perYear[0] ?? [];
  return (
    <Card className="overflow-hidden">
      <CardHeader title={title} />
      <div className="overflow-x-auto">
        <table className="w-full text-[13px] border-collapse">
          <thead>
            <tr className="bg-zinc-50 border-b border-zinc-200 text-[11px] uppercase tracking-[0.04em] text-zinc-500">
              <th className="text-left px-4 h-9 font-medium min-w-[18rem]">Ratio</th>
              <th className="text-left px-4 h-9 font-medium">Formule</th>
              <th className="text-left px-4 h-9 font-medium w-24">Norme</th>
              {years.map((y) => (
                <th key={y} className="num text-right px-4 h-9 font-medium w-36">{y}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, ri) => (
              <tr key={row.name} className="border-b border-zinc-100 last:border-b-0 hover:bg-zinc-50/70 align-top">
                <td className="px-4 py-2.5">
                  <div className="text-zinc-900">{row.name}</div>
                  {row.note && <div className="text-[12px] text-zinc-500 mt-0.5">{row.note}</div>}
                </td>
                <td className="px-4 py-2.5 text-[12px] text-zinc-500 font-mono whitespace-nowrap">{row.formula}</td>
                <td className="num px-4 py-2.5 text-[12px] text-zinc-600 whitespace-nowrap">{row.norme}</td>
                {perYear.map((yr, yi) => {
                  const cell = yr[ri];
                  const st = STATUS[cell.status];
                  return (
                    <td key={years[yi]} className="px-4 py-2.5 text-right whitespace-nowrap" title={st.label}>
                      <span className="num inline-flex items-center gap-2 font-medium text-zinc-900">
                        {cell.value}
                        <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function RatiosFinanciers({ actif, passif, tr }: Props) {
  const years = actif.years;
  const byYear = years.map((year) => buildSections(computeRatios(actif, passif, tr, year)));
  const sections = byYear[0] ?? [];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-5 flex-wrap text-[12px] text-zinc-600">
        {(["good", "warning", "bad", "neutral"] as Status[]).map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <span className={`h-1.5 w-1.5 rounded-full ${STATUS[s].dot}`} />
            {STATUS[s].label}
          </span>
        ))}
      </div>
      {sections.map((section, si) => (
        <SectionTable
          key={section.title}
          title={section.title}
          years={years}
          perYear={byYear.map((secs) => secs[si].rows)}
        />
      ))}
    </div>
  );
}
