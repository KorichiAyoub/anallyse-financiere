import { useState, useEffect } from "react";
import { invokeTauri } from "../lib/tauri";
import type { Company, CompanyInput } from "../types";
import { Button, Modal, inputCls } from "./ui";

interface Props {
  active: Company | null;
  onSwitch: (c: Company) => void;
  onClose: () => void;
}

const empty: CompanyInput = { name: "", nif: "", rc: "", capital: 0, activite: "", wilaya: "" };

export default function CompanyManager({ active, onSwitch, onClose }: Props) {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [editing, setEditing] = useState<Company | null>(null);
  const [form, setForm] = useState<CompanyInput>(empty);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    const list = await invokeTauri<Company[]>("list_companies");
    setCompanies(list);
  };

  useEffect(() => { load(); }, []);

  const handleSave = async () => {
    if (!form.name.trim()) { setError("Le nom est requis"); return; }
    setError("");
    try {
      if (editing) {
        await invokeTauri("update_company", { id: editing.id, input: form });
      } else {
        await invokeTauri("add_company", { input: form });
      }
      setForm(empty);
      setEditing(null);
      setAdding(false);
      await load();
    } catch (e: any) {
      setError(e.message ?? String(e));
    }
  };

  const handleDelete = async (id: number) => {
    if (companies.length <= 1) { setError("Impossible de supprimer la seule entreprise."); return; }
    await invokeTauri("delete_company", { id });
    await load();
  };

  const handleSwitch = async (c: Company) => {
    await invokeTauri("set_active_company", { id: c.id });
    onSwitch(c);
  };

  const wilayas = [
    "Adrar","Chlef","Laghouat","Oum El Bouaghi","Batna","Béjaïa","Biskra","Béchar",
    "Blida","Bouira","Tamanrasset","Tébessa","Tlemcen","Tiaret","Tizi Ouzou","Alger",
    "Djelfa","Jijel","Sétif","Saïda","Skikda","Sidi Bel Abbès","Annaba","Guelma",
    "Constantine","Médéa","Mostaganem","M'Sila","Mascara","Ouargla","Oran","El Bayadh",
    "Illizi","Bordj Bou Arréridj","Boumerdès","El Tarf","Tindouf","Tissemsilt","El Oued",
    "Khenchela","Souk Ahras","Tipaza","Mila","Aïn Defla","Naâma","Aïn Témouchent",
    "Ghardaïa","Relizane","Timimoun","Bordj Badji Mokhtar","Ouled Djellal","Béni Abbès",
    "In Salah","In Guezzam","Touggourt","Djanet","El M'Ghair","El Meniaa",
  ];

  const field = (label: string, key: keyof CompanyInput, opts: { span?: boolean; type?: string } = {}) => (
    <label className={`block text-[12px] font-medium text-zinc-600 ${opts.span ? "col-span-2" : ""}`}>
      {label}
      <input
        type={opts.type ?? "text"}
        value={form[key] as string | number}
        onChange={(e) => setForm((f) => ({ ...f, [key]: opts.type === "number" ? Number(e.target.value) : e.target.value }))}
        className={`${inputCls} mt-1 font-normal ${opts.type === "number" ? "num" : ""}`}
      />
    </label>
  );

  return (
    <Modal title="Entreprises" onClose={onClose} width="max-w-2xl">
      <ul className="divide-y divide-zinc-100">
        {companies.map((c) => {
          const isActive = active?.id === c.id;
          return (
            <li key={c.id} className="flex items-center gap-3 px-5 py-3">
              <div className={`h-8 w-8 rounded-md flex items-center justify-center text-[12px] font-semibold ${isActive ? "bg-accent-700 text-white" : "bg-zinc-100 text-zinc-600"}`}>
                {c.name.trim().slice(0, 2).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-medium text-zinc-900 truncate">
                  {c.name}
                  {isActive && <span className="ml-2 text-[11px] font-normal text-accent-600">Active</span>}
                </p>
                <p className="text-[12px] text-zinc-500 truncate">
                  {[c.nif && `NIF ${c.nif}`, c.rc && `RC ${c.rc}`, c.wilaya].filter(Boolean).join(" · ") || "Aucune information complémentaire"}
                </p>
              </div>
              <div className="flex gap-1.5 shrink-0">
                {!isActive && (
                  <Button size="sm" onClick={() => handleSwitch(c)}>Activer</Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  icon="pencil"
                  aria-label="Modifier"
                  onClick={() => { setEditing(c); setForm({ name: c.name, nif: c.nif, rc: c.rc, capital: c.capital, activite: c.activite, wilaya: c.wilaya }); setAdding(true); }}
                />
                <Button size="sm" variant="ghost" icon="trash" aria-label="Supprimer" className="hover:text-neg" onClick={() => handleDelete(c.id)} />
              </div>
            </li>
          );
        })}
      </ul>

      {error && !adding && <p className="px-5 pb-3 text-[12px] text-neg">{error}</p>}

      {!adding ? (
        <div className="px-5 py-3 border-t border-zinc-100">
          <Button icon="plus" variant="ghost" onClick={() => { setAdding(true); setEditing(null); setForm(empty); setError(""); }}>
            Nouvelle entreprise
          </Button>
        </div>
      ) : (
        <div className="border-t border-zinc-200 bg-zinc-50/60">
          <div className="px-5 pt-4 pb-2">
            <h3 className="text-[13px] font-semibold text-zinc-900">
              {editing ? `Modifier « ${editing.name} »` : "Nouvelle entreprise"}
            </h3>
          </div>
          <div className="grid grid-cols-2 gap-3 px-5 pb-4">
            {field("Raison sociale *", "name", { span: true })}
            {field("NIF", "nif")}
            {field("Registre du commerce", "rc")}
            {field("Capital social (DA)", "capital", { type: "number" })}
            <label className="block text-[12px] font-medium text-zinc-600">
              Wilaya
              <select
                value={form.wilaya}
                onChange={(e) => setForm((f) => ({ ...f, wilaya: e.target.value }))}
                className={`${inputCls} mt-1 font-normal`}
              >
                <option value="">—</option>
                {wilayas.map((w) => <option key={w} value={w}>{w}</option>)}
              </select>
            </label>
            {field("Activité", "activite", { span: true })}
          </div>
          {error && <p className="px-5 pb-2 text-[12px] text-neg">{error}</p>}
          <div className="flex justify-end gap-2 px-5 py-3 border-t border-zinc-200">
            <Button variant="ghost" onClick={() => { setAdding(false); setEditing(null); setError(""); }}>Annuler</Button>
            <Button variant="primary" onClick={handleSave}>{editing ? "Enregistrer" : "Créer"}</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
