"use client";

import { useEffect, useState } from "react";
import { Field, Modal, Section, StatusBadge } from "./ui";
import { Info, Row } from "./SaleForms";
import { useStore } from "@/lib/store";
import { PAYMENT_METHODS, type PaymentMethod, type Sale } from "@/lib/types";
import { addDays, computeTotals, fmtDate, money, paidOf, remainingOf, round2, statusOf, todayISO } from "@/lib/format";

type PayMode = "full" | "partial" | "none";

/** Step 2, finance: invoice number, payment status and VAT number */
export function InvoiceModal({ sale, onClose }: { sale: Sale | null; onClose: () => void }) {
  const { prepareInvoice, nextInvoiceNo, toast } = useStore();
  const [f, setF] = useState({
    invoiceNo: "",
    vatRate: 15,
    payMode: null as PayMode | null,
    percent: 0,
    amount: 0,
    vatReceiptNo: "",
    payDate: "",
    method: "Bank Transfer" as PaymentMethod,
    payRef: "",
    dueDate: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!sale) return;
    // an invoice sent back by the admin reopens with what finance entered before
    const pay = sale.payments[0];
    const paid = paidOf(sale);
    const redo = !!sale.invoiceNo;
    const status = statusOf(sale);
    setF({
      invoiceNo: sale.invoiceNo || nextInvoiceNo(sale.date),
      vatRate: sale.vatRate,
      payMode: !redo ? null : status === "Paid" ? "full" : status === "Partial" ? "partial" : "none",
      percent: status === "Partial" ? round2((paid / sale.total) * 100) : 0,
      amount: status === "Partial" ? paid : 0,
      vatReceiptNo: sale.vatReceiptNo,
      payDate: pay?.date ?? todayISO(),
      method: pay?.method ?? "Bank Transfer",
      payRef: pay?.reference ?? "",
      dueDate: redo && status !== "Paid" ? sale.dueDate : addDays(todayISO(), 30),
    });
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sale?.id]);

  if (!sale) return null;

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const totalsAt = (rate: number) => computeTotals(sale.quantity, sale.unitPrice, sale.discount, rate);
  const totals = totalsAt(f.vatRate);
  const paid = f.payMode === "full" ? totals.total : f.payMode === "partial" ? round2(f.amount) : 0;
  const remaining = Math.max(0, round2(totals.total - paid));
  const hasPayment = f.payMode === "full" || f.payMode === "partial";

  const save = () => {
    const e: Record<string, string> = {};
    if (!f.invoiceNo.trim()) e.invoiceNo = "Invoice number is required";
    if (!f.payMode) e.payMode = "Choose the payment status";
    if (f.payMode === "partial" && paid <= 0) e.amount = "Enter how much was paid";
    if (f.payMode === "partial" && paid >= totals.total) e.amount = "This covers the total. Choose 'Fully paid'";
    if (hasPayment && !f.vatReceiptNo.trim()) e.vatReceiptNo = "Required when fully or partly paid";
    if (hasPayment && !f.payDate) e.payDate = "Enter the payment date";
    if (f.payMode && f.payMode !== "full" && !f.dueDate) e.dueDate = "Enter when the balance is due";
    if (!Object.keys(e).length) {
      const err = prepareInvoice(sale.id, {
        invoiceNo: f.invoiceNo.trim(),
        vatReceiptNo: f.vatReceiptNo.trim(),
        vatRate: f.vatRate,
        ...totals,
        dueDate: f.payMode === "full" ? f.payDate : f.dueDate,
        payments: hasPayment ? [{ date: f.payDate, amount: paid, method: f.method, reference: f.payRef.trim() }] : [],
      });
      if (err) e.invoiceNo = err;
    }
    setErrors(e);
    if (Object.keys(e).length) return;
    toast(`Invoice ${f.invoiceNo.trim()} sent to the main admin for approval`);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title="Prepare invoice"
      subtitle={`${sale.quantity} × ${sale.productName} · ${sale.customerName}`}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={save}>Send for approval</button>
        </>
      }
    >
      {sale.returnNote && (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"><b>Sent back by the main admin:</b> {sale.returnNote}</p>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <div>
          <Section title="Invoice">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Invoice number *" error={errors.invoiceNo} hint="Next number suggested, you can change it">
                <input className="input font-mono" value={f.invoiceNo} onChange={(e) => set("invoiceNo", e.target.value)} />
              </Field>
              <Field label="VAT rate">
                <select
                  className="input"
                  value={f.vatRate}
                  onChange={(e) => {
                    const vatRate = Number(e.target.value);
                    setF((x) => ({ ...x, vatRate, amount: round2((totalsAt(vatRate).total * x.percent) / 100) }));
                  }}
                >
                  <option value={15}>15% (standard)</option>
                  <option value={0}>0% (exempt)</option>
                </select>
              </Field>
            </div>
          </Section>
          <Section title="Payment" className="mb-0">
            <div className="grid grid-cols-3 gap-2">
              {([["full", "Fully paid"], ["partial", "Partly paid"], ["none", "Not paid yet"]] as [PayMode, string][]).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={f.payMode === k}
                  onClick={() => set("payMode", k)}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                    f.payMode === k ? "border-brand-600 bg-brand-50 text-brand-800 ring-2 ring-brand-200" : "border-[var(--line)] text-[var(--ink-2)] hover:bg-brand-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {errors.payMode && <p className="mt-1 text-xs text-red-600">{errors.payMode}</p>}
            <div className="mt-4 grid grid-cols-2 gap-4">
              {f.payMode === "partial" && (
                <>
                  <Field label="Percent paid (%) *">
                    <input type="number" min={0} max={100} step="0.01" className="input num" value={f.percent || ""}
                      onChange={(e) => {
                        const percent = Number(e.target.value);
                        setF((x) => ({ ...x, percent, amount: round2((totals.total * percent) / 100) }));
                      }} />
                  </Field>
                  <Field label="Amount paid (ETB) *" error={errors.amount}>
                    <input type="number" min={0} step="0.01" className="input num" value={f.amount || ""}
                      onChange={(e) => {
                        const amount = Number(e.target.value);
                        setF((x) => ({ ...x, amount, percent: round2((amount / totals.total) * 100) }));
                      }} />
                  </Field>
                </>
              )}
              {hasPayment && (
                <>
                  <Field label="VAT number *" error={errors.vatReceiptNo}>
                    <input className="input font-mono" placeholder="FS00000000" value={f.vatReceiptNo} onChange={(e) => set("vatReceiptNo", e.target.value)} />
                  </Field>
                  <Field label="Payment date *" error={errors.payDate}>
                    <input type="date" className="input" value={f.payDate} onChange={(e) => set("payDate", e.target.value)} />
                  </Field>
                  <Field label="Payment method">
                    <select className="input" value={f.method} onChange={(e) => set("method", e.target.value as PaymentMethod)}>
                      {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
                    </select>
                  </Field>
                  <Field label="Payment ref. (TRX / cheque no.)">
                    <input className="input font-mono" value={f.payRef} onChange={(e) => set("payRef", e.target.value)} />
                  </Field>
                </>
              )}
              {f.payMode && f.payMode !== "full" && (
                <Field label="Balance due date *" error={errors.dueDate}>
                  <input type="date" className="input" value={f.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
                </Field>
              )}
            </div>
          </Section>
        </div>
        <aside className="h-fit rounded-xl bg-brand-900 p-5 text-sm text-brand-100">
          <p className="text-xs font-semibold uppercase tracking-wider text-lime-accent">From {sale.salesPerson || "Sales"}</p>
          <dl className="mt-3 space-y-2">
            <Row k={`${sale.quantity} × ${money(sale.unitPrice)}`} v={money(sale.quantity * sale.unitPrice)} />
            {sale.discount > 0 && <Row k="Discount" v={"− " + money(sale.discount)} />}
            <Row k={`VAT ${f.vatRate}%`} v={money(totals.vatAmount)} />
            <div className="my-2 border-t border-brand-700" />
            <Row k="Total" v={money(totals.total)} big />
            <Row k="Paid" v={money(paid)} />
            <Row k="Remaining" v={money(remaining)} />
          </dl>
          {sale.notes && <p className="mt-3 text-xs text-brand-200">Note: {sale.notes}</p>}
        </aside>
      </div>
    </Modal>
  );
}

/** Step 3, main admin: approving is what takes the item out of the store */
export function ApprovalModal({ sale, onClose }: { sale: Sale | null; onClose: () => void }) {
  const { products, approveSale, returnToFinance, toast } = useStore();
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    setReturning(false);
    setNote("");
    setErr("");
  }, [sale?.id]);

  if (!sale) return null;
  const product = products.find((p) => p.id === sale.productId);
  const inStore = product?.quantity ?? 0;

  const approve = () => {
    const e = approveSale(sale.id);
    if (e) return setErr(e);
    toast(`${sale.invoiceNo} approved, ${sale.quantity} taken out of the store`);
    onClose();
  };

  const sendBack = () => {
    if (!note.trim()) return setErr("Tell Finance what to correct");
    returnToFinance(sale.id, note.trim());
    toast(`${sale.invoiceNo} sent back to Finance`);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={`Approve ${sale.invoiceNo}`}
      subtitle={`${fmtDate(sale.date)} · sold by ${sale.salesPerson || "—"}`}
      footer={
        returning ? (
          <>
            <button className="btn-ghost" onClick={() => { setReturning(false); setErr(""); }}>Back</button>
            <button className="btn-danger" onClick={sendBack}>Send back to Finance</button>
          </>
        ) : (
          <>
            <button className="btn-ghost" onClick={() => { setReturning(true); setErr(""); }}>Send back…</button>
            <button className="btn-primary" onClick={approve} disabled={inStore < sale.quantity}>Approve &amp; release stock</button>
          </>
        )
      }
    >
      <div className="mb-4"><StatusBadge status={statusOf(sale)} /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Info title="Item" rows={[
          ["Item", sale.productName], ["Brand", product?.brand || "—"], ["Quantity", String(sale.quantity)],
          ["Sold price / unit", money(sale.unitPrice)], ["List price / unit", product ? money(product.sellingPrice) : "—"],
        ]} />
        <Info title="Invoice" rows={[
          ["Customer", sale.customerName], ["Total incl. VAT", money(sale.total)],
          ["Paid", `${money(paidOf(sale))} (${sale.total ? round2((paidOf(sale) / sale.total) * 100) : 0}%)`],
          ["Remaining", money(remainingOf(sale))], ["VAT number", sale.vatReceiptNo || "—"],
        ]} />
      </div>
      <p className={`mt-4 rounded-lg px-3 py-2 text-sm ${inStore < sale.quantity ? "bg-red-50 text-red-700" : "bg-brand-50 text-[var(--ink-2)]"}`}>
        {inStore < sale.quantity
          ? `Not enough stock: ${inStore} in the store, ${sale.quantity} needed.`
          : <>In the store: <b className="num">{inStore}</b> → <b className="num">{inStore - sale.quantity}</b> after approval</>}
      </p>
      {sale.notes && <p className="mt-3 text-sm text-[var(--ink-2)]"><b>Notes:</b> {sale.notes}</p>}
      {returning && (
        <Field label="What should Finance correct? *" className="mt-4">
          <textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
        </Field>
      )}
      {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
    </Modal>
  );
}
