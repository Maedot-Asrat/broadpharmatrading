"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import type { Sale } from "@/lib/types";
import { fmtDate, int, money, statusOf } from "@/lib/format";
import { Card, Empty, PageHeader, StatusBadge } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { SaleFormModal } from "@/components/SaleForms";
import { ApprovalModal, InvoiceModal } from "@/components/SaleWorkflow";

export default function RequestsPage() {
  const { requests, role, deleteSale, toast } = useStore();
  const [newOpen, setNewOpen] = useState(false);
  const [invoicing, setInvoicing] = useState<Sale | null>(null);
  const [approving, setApproving] = useState<Sale | null>(null);

  const toInvoice = requests.filter((s) => s.stage === "Awaiting invoice");
  const toApprove = requests.filter((s) => s.stage === "Awaiting approval");

  const cancel = (s: Sale) => {
    if (!confirm(`Cancel the sale of ${s.quantity} × ${s.productName} to ${s.customerName}?`)) return;
    deleteSale(s.id);
    toast("Sale cancelled, stock unchanged");
  };

  const cancelButton = (s: Sale) => (
    <button className="icon-btn hover:!bg-red-50 hover:!text-red-600" title="Cancel sale" onClick={() => cancel(s)}><Icon name="trash" /></button>
  );

  return (
    <>
      <PageHeader
        title="Sales in Progress"
        subtitle="Sales registers the sale → Finance prepares the invoice → Main admin approves and stock decreases"
        actions={role !== "Finance" && (
          <button className="btn-primary" onClick={() => setNewOpen(true)}><Icon name="plus" /> New sale</button>
        )}
      />
      <div className="space-y-6">
        <Card title={`Awaiting invoice (${toInvoice.length})`} subtitle="With Finance" bodyClass="p-0">
          <RequestTable
            rows={toInvoice}
            empty="No sales waiting for an invoice."
            actions={(s) => (
              <>
                {role !== "Sales" && (
                  <button className="btn-light px-2.5 py-1 text-xs" onClick={() => setInvoicing(s)}><Icon name="receipt" className="h-3.5 w-3.5" /> Prepare invoice</button>
                )}
                {cancelButton(s)}
              </>
            )}
          />
        </Card>
        <Card title={`Awaiting approval (${toApprove.length})`} subtitle="With the main admin" bodyClass="p-0">
          <RequestTable
            rows={toApprove}
            empty="No invoices waiting for approval."
            actions={(s) => role === "Admin" && (
              <>
                <button className="btn-light px-2.5 py-1 text-xs" onClick={() => setApproving(s)}><Icon name="check" className="h-3.5 w-3.5" /> Review</button>
                {cancelButton(s)}
              </>
            )}
          />
        </Card>
      </div>

      <SaleFormModal open={newOpen} onClose={() => setNewOpen(false)} />
      <InvoiceModal sale={invoicing} onClose={() => setInvoicing(null)} />
      <ApprovalModal sale={approving} onClose={() => setApproving(null)} />
    </>
  );
}

function RequestTable({ rows, empty, actions }: { rows: Sale[]; empty: string; actions: (s: Sale) => React.ReactNode }) {
  if (!rows.length) return <Empty text={empty} />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead className="bg-brand-50/60">
          <tr>
            <th className="th">Date / invoice</th><th className="th">Item</th><th className="th">Customer</th>
            <th className="th text-right">Qty</th><th className="th text-right">Sold price</th><th className="th text-right">Total</th>
            <th className="th">Status</th><th className="th" />
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--line)]">
          {rows.map((s) => (
            <tr key={s.id} className="hover:bg-brand-50/40">
              <td className="td text-[var(--ink-2)]">
                {fmtDate(s.date)}
                {s.invoiceNo && <span className="block font-mono text-xs font-semibold text-brand-700">{s.invoiceNo}</span>}
              </td>
              <td className="td max-w-[220px] truncate font-medium" title={s.productName}>{s.productName}</td>
              <td className="td">
                {s.customerName}
                <span className="block text-xs text-[var(--ink-3)]">Sold by {s.salesPerson || "—"}</span>
              </td>
              <td className="td num text-right">{int(s.quantity)}</td>
              <td className="td num text-right">{money(s.unitPrice)}</td>
              <td className="td num text-right font-semibold">{money(s.total)}</td>
              <td className="td" title={s.returnNote || undefined}>
                <StatusBadge status={s.returnNote ? "Sent back" : s.stage === "Awaiting approval" ? statusOf(s) : s.stage} />
              </td>
              <td className="td"><div className="flex items-center justify-end gap-1">{actions(s)}</div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
