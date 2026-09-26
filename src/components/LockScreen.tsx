import { useEffect, useState } from "react";
import { invokeTauri } from "../lib/tauri";
import { Button, Icon } from "./ui";

interface Props {
  onUnlock: () => void;
  hasPin: boolean;
}

export default function LockScreen({ onUnlock, hasPin }: Props) {
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleDigit = (d: string) => {
    if (pin.length < 6) setPin((p) => p + d);
  };
  const handleDelete = () => setPin((p) => p.slice(0, -1));

  const handleSubmit = async () => {
    if (loading) return;
    if (pin.length < 4) { setError("Le code doit contenir au moins 4 chiffres."); return; }
    setLoading(true);
    setError("");
    try {
      if (!hasPin) {
        if (pin !== confirm) { setError("Les deux codes ne correspondent pas."); setPin(""); setConfirm(""); return; }
        await invokeTauri<void>("setup_pin", { pin });
        onUnlock();
      } else {
        const ok = await invokeTauri<boolean>("verify_pin", { pin });
        if (ok) { onUnlock(); }
        else { setError("Code incorrect."); setPin(""); }
      }
    } catch (e: any) {
      setError(e.message ?? String(e));
    } finally {
      setLoading(false);
    }
  };

  const digits = ["1","2","3","4","5","6","7","8","9","","0","del"];

  const press = (d: string) => {
    if (d === "del") {
      if (!hasPin && pin.length === 6) setConfirm((c) => c.slice(0, -1));
      else handleDelete();
    } else if (d !== "") {
      if (!hasPin && pin.length === 6 && confirm.length < 6) setConfirm((c) => c + d);
      else handleDigit(d);
    }
  };

  // Physical keyboard support
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("del");
      else if (e.key === "Enter") handleSubmit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const Dots = ({ count }: { count: number }) => (
    <div className="flex gap-2.5 justify-center">
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className={`h-2.5 w-2.5 rounded-full transition-colors ${i < count ? "bg-zinc-900" : "bg-zinc-200"}`}
        />
      ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f4f4f2] flex items-center justify-center p-6">
      <div className="w-[320px] rounded-lg border border-zinc-200 bg-white p-8 shadow-[0_8px_32px_-12px_rgba(0,0,0,0.15)]">
        <div className="flex flex-col items-center text-center">
          <div className="h-10 w-10 rounded-md bg-accent-700 text-white flex items-center justify-center">
            <Icon name="lock" size={18} />
          </div>
          <h1 className="mt-4 text-[15px] font-semibold text-zinc-900">Analyse financière</h1>
          <p className="mt-1 text-[13px] text-zinc-500">
            {hasPin ? "Saisissez votre code PIN" : "Définissez un code PIN (4 à 6 chiffres)"}
          </p>
        </div>

        <div className="mt-6 space-y-3">
          <Dots count={pin.length} />
          {!hasPin && (
            <>
              <p className="text-center text-[12px] text-zinc-500">Confirmation</p>
              <Dots count={confirm.length} />
            </>
          )}
        </div>

        <p className="h-5 mt-3 text-center text-[12px] text-neg">{error}</p>

        <div className="mt-2 grid grid-cols-3 gap-2">
          {digits.map((d, i) => (
            <button
              key={i}
              onClick={() => press(d)}
              disabled={loading || d === ""}
              className={`num h-12 rounded-md text-[17px] text-zinc-900 transition-colors ${
                d === "" ? "invisible" : "border border-zinc-200 hover:bg-zinc-50 active:bg-zinc-100"
              }`}
              aria-label={d === "del" ? "Effacer" : d}
            >
              {d === "del" ? <Icon name="backspace" size={18} className="mx-auto text-zinc-500" /> : d}
            </button>
          ))}
        </div>

        <Button
          variant="primary"
          onClick={handleSubmit}
          disabled={loading || pin.length < 4}
          className="mt-4 w-full h-10"
        >
          {loading ? "Vérification…" : hasPin ? "Déverrouiller" : "Enregistrer le code"}
        </Button>
      </div>
    </div>
  );
}
