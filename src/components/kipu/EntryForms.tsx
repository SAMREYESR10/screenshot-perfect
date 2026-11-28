import { Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { useKipu } from "@/lib/kipu/store";
import type { Commitment, Currency, Income, Priority } from "@/lib/kipu/types";

import { BottomSheet } from "./BottomSheet";
import { inputClass, primaryButton } from "./bits";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function SheetBody({
  title,
  error,
  onSubmit,
  onDelete,
  children,
}: {
  title: string;
  error: string;
  onSubmit: (e: FormEvent) => void;
  onDelete: (() => void) | null;
  children: React.ReactNode;
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-4 overflow-y-auto px-5 pt-4 pb-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-extrabold">{title}</h2>
        {onDelete ? (
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm font-semibold text-destructive-strong"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Eliminar
          </button>
        ) : null}
      </div>
      {children}
      {error ? (
        <p role="alert" className="text-sm font-medium text-destructive-strong">
          {error}
        </p>
      ) : null}
      <button type="submit" className={primaryButton}>
        Guardar
      </button>
    </form>
  );
}

export function CommitmentForm({ item, onClose }: { item: Commitment | null; onClose: () => void }) {
  const { state, saveCommitment, removeCommitment } = useKipu();
  const [concept, setConcept] = useState(item?.concept ?? "");
  const [amount, setAmount] = useState(item ? String(item.amount) : "");
  const [currency, setCurrency] = useState<Currency>(item?.currency ?? "PEN");
  const [dueDate, setDueDate] = useState(item?.dueDate ?? "");
  const [priority, setPriority] = useState<Priority>(item?.priority ?? "media");
  const [error, setError] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const value = Number(amount);
    if (!concept.trim() || !(value > 0) || !dueDate) {
      setError("Completa el concepto, un importe mayor a cero y la fecha.");
      return;
    }
    saveCommitment(
      { concept: concept.trim(), amount: value, currency, dueDate, priority },
      item?.id ?? null,
    );
    onClose();
  }

  return (
    <BottomSheet label={item ? "Editar compromiso" : "Nuevo compromiso"} onClose={onClose}>
      <SheetBody
        title={item ? "Editar compromiso" : "Nuevo compromiso"}
        error={error}
        onSubmit={submit}
        onDelete={
          item
            ? () => {
                removeCommitment(item.id);
                onClose();
              }
            : null
        }
      >
        <Field label="Concepto">
          <input
            className={inputClass}
            value={concept}
            onChange={(e) => setConcept(e.target.value)}
            maxLength={60}
          />
        </Field>
        <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
          <Field label="Importe">
            <input
              className={inputClass}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label="Moneda">
            <select
              className={inputClass}
              value={currency}
              onChange={(e) => setCurrency(e.target.value === "USD" ? "USD" : "PEN")}
            >
              <option value="PEN">PEN</option>
              <option value="USD">USD</option>
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Vence el">
            <input
              className={inputClass}
              type="date"
              min={state.today}
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </Field>
          <Field label="Prioridad">
            <select
              className={inputClass}
              value={priority}
              onChange={(e) =>
                setPriority(
                  e.target.value === "alta" ? "alta" : e.target.value === "baja" ? "baja" : "media",
                )
              }
            >
              <option value="alta">Alta</option>
              <option value="media">Media</option>
              <option value="baja">Baja</option>
            </select>
          </Field>
        </div>
      </SheetBody>
    </BottomSheet>
  );
}

export function IncomeForm({ item, onClose }: { item: Income | null; onClose: () => void }) {
  const { state, saveIncome, removeIncome } = useKipu();
  const [concept, setConcept] = useState(item?.concept ?? "");
  const [amount, setAmount] = useState(item ? String(item.amount) : "");
  const [currency, setCurrency] = useState<Currency>(item?.currency ?? "USD");
  const [expectedDate, setExpectedDate] = useState(item?.expectedDate ?? "");
  const [status, setStatus] = useState<Income["status"]>(item?.status ?? "pendiente");
  const [error, setError] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const value = Number(amount);
    if (!concept.trim() || !(value > 0) || !expectedDate) {
      setError("Completa el concepto, un importe mayor a cero y la fecha.");
      return;
    }
    saveIncome(
      { concept: concept.trim(), amount: value, currency, expectedDate, status },
      item?.id ?? null,
    );
    onClose();
  }

  return (
    <BottomSheet label={item ? "Editar ingreso" : "Nuevo ingreso"} onClose={onClose}>
      <SheetBody
        title={item ? "Editar ingreso" : "Nuevo ingreso"}
        error={error}
        onSubmit={submit}
        onDelete={
          item
            ? () => {
                removeIncome(item.id);
                onClose();
              }
            : null
        }
      >
        <Field label="Concepto">
          <input
            className={inputClass}
            value={concept}
            onChange={(e) => setConcept(e.target.value)}
            maxLength={60}
          />
        </Field>
        <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
          <Field label="Importe">
            <input
              className={inputClass}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label="Moneda">
            <select
              className={inputClass}
              value={currency}
              onChange={(e) => setCurrency(e.target.value === "USD" ? "USD" : "PEN")}
            >
              <option value="USD">USD</option>
              <option value="PEN">PEN</option>
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Fecha esperada">
            <input
              className={inputClass}
              type="date"
              min={state.today}
              value={expectedDate}
              onChange={(e) => setExpectedDate(e.target.value)}
            />
          </Field>
          <Field label="Estado">
            <select
              className={inputClass}
              value={status}
              onChange={(e) =>
                setStatus(e.target.value === "confirmado" ? "confirmado" : "pendiente")
              }
            >
              <option value="confirmado">Confirmado</option>
              <option value="pendiente">Pendiente</option>
            </select>
          </Field>
        </div>
      </SheetBody>
    </BottomSheet>
  );
}
