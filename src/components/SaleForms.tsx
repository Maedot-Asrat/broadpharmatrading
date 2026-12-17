"use client";

import { useEffect, useMemo, useState } from "react";
import { Field, Modal, Section, StatusBadge } from "./ui";
import { useStore } from "@/lib/store";
import { CATEGORIES, PAYMENT_METHODS, type PaymentMethod, type Sale } from "@/lib/types";
import {
  addDays, computeTotals, fmtDate, warrantyLabel, isOverdue, money, paidOf, remainingOf, round2, statusOf, todayISO,
} from "@/lib/format";

/** Standard rate; Finance can switch to exempt on the invoice */
const VAT_RATE = 15;

/** Step 1, salesperson: what was sold, to whom, at what price */
export function SaleFormModal({ open, onClose, presetProductId }: { open: boolean; onClose: () => void; presetProductId?: string }) {
  const { products, sales, requests, requestSale, availableOf, toast } = useStore();

  const customers = useMemo(() => {
    const m = new Map<string, { tin: string; phone: string }>();
    [...requests, ...sales].forEach((s) => !m.has(s.customerName) && m.set(s.customerName, { tin: s.customerTin, phone: s.customerPhone }));
    return m;
  }, [sales, requests]);

  const blank = () => ({
    date: todayISO(),
    productId: presetProductId ?? "",
    quantity: 0,
    unitPrice: 0,
    discount: 0,
    customerName: "",
    customerTin: "",
    customerPhone: "",
    salesPerson: "",
    notes: "",
  });
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    const b = blank();
    const p = products.find((x) => x.id === b.productId);
    if (p) b.unitPrice = p.sellingPrice;
    setF(b);
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, presetProductId]);

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const product = products.find((p) => p.id === f.productId);
  const totals = computeTotals(f.quantity || 0, f.unitPrice || 0, f.discount || 0, VAT_RATE);
  const available = product ? availableOf(product) : 0;

  const pickProduct = (id: string) => {
    const p = products.find((x) => x.id === id);
    setF((x) => ({ ...x, productId: id, unitPrice: p ? p.sellingPrice : 0 }));
  };

  const pickCustomer = (name: string) => {
    const c = customers.get(name);
    setF((x) => ({ ...x, customerName: name, ...(c ? { customerTin: c.tin, customerPhone: c.phone } : {}) }));
  };

  const save = () => {
    const e: Record<string, string> = {};
    if (!product) e.productId = "Select a product";
    if (!f.quantity || f.quantity <= 0) e.quantity = "Enter quantity";
    else if (product && f.quantity > available) e.quantity = `Only ${available} ${product.unit} available`;
    if (!f.unitPrice || f.unitPrice <= 0) e.unitPrice = "Enter sold price";
    if (!f.customerName.trim()) e.customerName = "Customer is required";
    if (!f.salesPerson.trim()) e.salesPerson = "Enter who is selling";
    if (totals.total <= 0) e.discount = "Discount is larger than the price";
    if (!f.date) e.date = "Enter the sale date";
    setErrors(e);
    if (Object.keys(e).length || !product) return;

    requestSale({
      date: f.date,
      productId: product.id,
      productName: product.name,
      quantity: f.quantity,
      unitPrice: round2(f.unitPrice),
      unitCost: product.unitCost,
      discount: round2(f.discount || 0),
      vatRate: VAT_RATE,
      ...totals,
      customerName: f.customerName.trim(),
      customerTin: f.customerTin.trim(),
      customerPhone: f.customerPhone.trim(),
      salesPerson: f.salesPerson.trim(),
      dueDate: addDays(f.date, 30),
      notes: f.notes.trim(),
    });
    toast("Sale sent to Finance to prepare the invoice");
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title="New sale"
      subtitle="Goes to Finance for the invoice, then to the main admin for approval"
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={save}>Send to Finance</button>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <div>
          <Section title="Product">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Field label="Product *" error={errors.productId} className="col-span-2 sm:col-span-4"
                hint={product ? `In store: ${product.quantity} ${product.unit}${available < product.quantity ? ` (${product.quantity - available} in sales in progress)` : ""} · Brand ${product.brand || "—"} · Latest batch ${product.lotNumber || "—"}${product.expDate ? `, exp. ${fmtDate(product.expDate)}` : ""} · List price ${money(product.sellingPrice)} · Warranty ${warrantyLabel(product.warrantyMonths)}${product.requiresInstallation ? " · Installation required" : ""}` : undefined}>
                <select className="input" value={f.productId} onChange={(e) => pickProduct(e.target.value)}>
                  <option value="">Select product…</option>
                  {CATEGORIES.map((cat) => {
                    const list = products.filter((p) => p.category === cat);
                    if (!list.length) return null;
                    return (
                      <optgroup key={cat} label={cat}>
                        {list.map((p) => (
                          <option key={p.id} value={p.id} disabled={availableOf(p) <= 0}>
                            {p.id} · {p.name} ({availableOf(p)} {p.unit} available)
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
              </Field>
              <Field label={`Quantity${product ? ` (${product.unit})` : ""} *`} error={errors.quantity}>
                <input type="number" min={1} className="input num" value={f.quantity || ""} onChange={(e) => set("quantity", Number(e.target.value))} />
              </Field>
              <Field label="Sold price / unit *" error={errors.unitPrice}>
                <input type="number" step="0.01" className="input num" value={f.unitPrice || ""} onChange={(e) => set("unitPrice", Number(e.target.value))} />
              </Field>
              <Field label="Discount (ETB)" error={errors.discount}>
                <input type="number" step="0.01" className="input num" value={f.discount || ""} onChange={(e) => set("discount", Number(e.target.value))} />
              </Field>
            </div>
          </Section>

          <Section title="Customer">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Field label="Sale date *" error={errors.date}>
                <input type="date" className="input" value={f.date} onChange={(e) => set("date", e.target.value)} />
              </Field>
              <Field label="Sales person *" error={errors.salesPerson} className="sm:col-span-2">
                <input className="input" value={f.salesPerson} onChange={(e) => set("salesPerson", e.target.value)} />
              </Field>
              <Field label="Customer *" error={errors.customerName} className="col-span-2 sm:col-span-1">
                <input className="input" list="bp-customers" placeholder="Hospital, clinic, lab or factory" value={f.customerName} onChange={(e) => pickCustomer(e.target.value)} />
                <datalist id="bp-customers">
                  {[...customers.keys()].map((c) => <option key={c} value={c} />)}
                </datalist>
              </Field>
              <Field label="Customer TIN">
                <input className="input font-mono" value={f.customerTin} onChange={(e) => set("customerTin", e.target.value)} />
              </Field>
              <Field label="Phone">
                <input className="input" value={f.customerPhone} onChange={(e) => set("customerPhone", e.target.value)} />
              </Field>
            </div>
          </Section>

          <Field label="Notes for Finance">
            <input className="input" value={f.notes} onChange={(e) => set("notes", e.target.value)} />
          </Field>
        </div>

        {/* summary */}
        <aside className="h-fit rounded-xl bg-brand-900 p-5 text-sm text-brand-100 lg:sticky lg:top-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-lime-accent">Summary</p>
          <p className="mt-2 line-clamp-2 font-medium text-white">{product?.name ?? "No product selected"}</p>
          <dl className="mt-4 space-y-2">
            <Row k={`${f.quantity || 0} × ${money(f.unitPrice || 0)}`} v={money((f.quantity || 0) * (f.unitPrice || 0))} />
            {f.discount > 0 && <Row k="Discount" v={"− " + money(f.discount)} />}
            <Row k="Subtotal (excl. VAT)" v={money(totals.subtotal)} />
            <Row k={`VAT ${VAT_RATE}%`} v={money(totals.vatAmount)} />
            <div className="my-2 border-t border-brand-700" />
            <Row k="Total" v={money(totals.total)} big />
            <p className="pt-2 text-xs text-brand-300">Stock only decreases after the main admin approves.</p>
          </dl>
        </aside>
      </div>
    </Modal>
  );
}

export function Row({ k, v, big }: { k: string; v: string; big?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt>{k}</dt>
      <dd className={`num text-right ${big ? "text-lg font-semibold text-white" : "text-white"}`}>{v}</dd>
    </div>
  );
}

export function PaymentModal({ sale, onClose }: { sale: Sale | null; onClose: () => void }) {
  const { addPayment, toast } = useStore();
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(todayISO());
  const [method, setMethod] = useState<PaymentMethod>("Bank Transfer");
  const [ref, setRef] = useState("");
  const [vat, setVat] = useState("");
  const [vatErr, setVatErr] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!sale) return;
    setAmount(remainingOf(sale));
    setDate(todayISO());
    setRef("");
    setVat("");
    setVatErr("");
    setErr("");
  }, [sale]);

  if (!sale) return null;
  const rem = remainingOf(sale);

  const save = () => {
    if (amount <= 0) return setErr("Enter an amount");
    if (amount > rem + 0.005) return setErr(`Cannot exceed remaining ${money(rem)}`);
    setErr("");
    if (!sale.vatReceiptNo && !vat.trim()) return setVatErr("A VAT number is required once money is received");
    addPayment(sale.id, { amount, date, method, reference: ref }, vat.trim());
    toast(`Payment of ${money(amount)} recorded for ${sale.invoiceNo}`);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Record payment"
      subtitle={`${sale.invoiceNo} · ${sale.customerName}`}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={save}>Save payment</button>
        </>
      }
    >
      <div className="mb-4 grid grid-cols-3 gap-2 text-center text-sm">
        <Mini k="Invoice total" v={money(sale.total)} />
        <Mini k="Paid so far" v={money(paidOf(sale))} />
        <Mini k="Remaining" v={money(rem)} warn />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Amount (ETB) *" error={err}>
          <input type="number" step="0.01" className="input num" value={amount || ""} onChange={(e) => setAmount(Number(e.target.value))} autoFocus />
        </Field>
        <Field label="Payment date">
          <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Method">
          <select className="input" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
          </select>
        </Field>
        <Field label="Reference (TRX / cheque no.)">
          <input className="input font-mono" value={ref} onChange={(e) => setRef(e.target.value)} />
        </Field>
        {!sale.vatReceiptNo && (
          <Field label="VAT number *" error={vatErr} className="col-span-2">
            <input className="input font-mono" placeholder="FS00000000" value={vat} onChange={(e) => setVat(e.target.value)} />
          </Field>
        )}
      </div>
      <div className="mt-3 flex gap-2">
        <button className="btn-light text-xs" onClick={() => setAmount(rem)}>Full balance</button>
        <button className="btn-light text-xs" onClick={() => setAmount(round2(rem / 2))}>Half</button>
      </div>
    </Modal>
  );
}

function Mini({ k, v, warn }: { k: string; v: string; warn?: boolean }) {
  return (
    <div className={`rounded-lg px-2 py-2 ${warn ? "bg-amber-50" : "bg-brand-50"}`}>
      <p className="text-[11px] text-[var(--ink-3)]">{k}</p>
      <p className={`num font-semibold ${warn ? "text-amber-800" : "text-brand-900"}`}>{v}</p>
    </div>
  );
}

export function SaleDetailModal({
  sale,
  onClose,
  onPay,
}: {
  sale: Sale | null;
  onClose: () => void;
  onPay: (s: Sale) => void;
}) {
  const { deleteSale, role, toast } = useStore();
  if (!sale) return null;
  const status = statusOf(sale);
  const overdue = isOverdue(sale);
  const rem = remainingOf(sale);

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={`Invoice ${sale.invoiceNo}`}
      subtitle={`${fmtDate(sale.date)} · VAT no. ${sale.vatReceiptNo || "—"} · Approved ${fmtDate(sale.approvedOn)}`}
      footer={
        <>
          {role === "Admin" && <button
            className="btn-ghost mr-auto text-red-600 hover:text-red-700"
            onClick={() => {
              if (confirm(`Delete sale ${sale.invoiceNo}? Stock will be returned.`)) {
                deleteSale(sale.id);
                toast(`${sale.invoiceNo} deleted`);
                onClose();
              }
            }}
          >
            Delete sale
          </button>}
          <button className="btn-ghost" onClick={() => window.print()}>Print</button>
          {rem > 0 && role !== "Sales" && <button className="btn-primary" onClick={() => onPay(sale)}>Record payment</button>}
        </>
      }
    >
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <StatusBadge status={status} />
        {overdue && <StatusBadge status="Overdue" />}
        {rem > 0 && <span className="text-sm text-[var(--ink-2)]">Balance due {fmtDate(sale.dueDate)}</span>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Info title="Customer" rows={[["Name", sale.customerName], ["TIN", sale.customerTin || "—"], ["Phone", sale.customerPhone || "—"], ["Sales person", sale.salesPerson || "—"]]} />
        <Info title="Product" rows={[["Product", sale.productName], ["Product ID", sale.productId], ["Quantity", String(sale.quantity)], ["Sold price / unit", money(sale.unitPrice)]]} />
      </div>
      <div className="mt-4 overflow-hidden rounded-xl border border-[var(--line)]">
        <table className="w-full text-sm">
          <tbody className="divide-y divide-[var(--line)]">
            <TR k="Gross amount" v={money(sale.quantity * sale.unitPrice)} />
            {sale.discount > 0 && <TR k="Discount" v={"− " + money(sale.discount)} />}
            <TR k="Subtotal (excl. VAT)" v={money(sale.subtotal)} />
            <TR k={`VAT (${sale.vatRate}%)`} v={money(sale.vatAmount)} />
            <TR k="Invoice total" v={money(sale.total)} strong />
            <TR k="Total paid" v={money(paidOf(sale))} />
            <TR k="Remaining balance" v={money(rem)} strong warn={rem > 0} />
          </tbody>
        </table>
      </div>
      <h4 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-brand-700">Payment history</h4>
      {sale.payments.length === 0 ? (
        <p className="text-sm text-[var(--ink-3)]">No payments received yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
          <table className="w-full text-sm">
            <thead className="bg-brand-50">
              <tr><th className="th">Date</th><th className="th">Method</th><th className="th">Reference</th><th className="th text-right">Amount</th></tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {sale.payments.map((p) => (
                <tr key={p.id}>
                  <td className="td">{fmtDate(p.date)}</td>
                  <td className="td">{p.method}</td>
                  <td className="td font-mono text-xs">{p.reference || "—"}</td>
                  <td className="td num text-right font-medium">{money(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {sale.notes && <p className="mt-4 text-sm text-[var(--ink-2)]"><b>Notes:</b> {sale.notes}</p>}
    </Modal>
  );
}

export function Info({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <div className="rounded-xl bg-brand-50/70 p-4">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand-700">{title}</p>
      <dl className="space-y-1 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4">
            <dt className="text-[var(--ink-3)]">{k}</dt>
            <dd className="text-right font-medium text-brand-950">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function TR({ k, v, strong, warn }: { k: string; v: string; strong?: boolean; warn?: boolean }) {
  return (
    <tr className={strong ? "bg-brand-50/60" : ""}>
      <td className={`px-4 py-2 ${strong ? "font-semibold" : "text-[var(--ink-2)]"}`}>{k}</td>
      <td className={`num px-4 py-2 text-right ${strong ? "font-semibold" : ""} ${warn ? "text-amber-700" : "text-brand-950"}`}>{v}</td>
    </tr>
  );
}
