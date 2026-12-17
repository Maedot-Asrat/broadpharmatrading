"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ROLES, type Payment, type Product, type Role, type Sale, type StockEntry } from "./types";
import { generateSeed } from "./seed";
import { round2, todayISO } from "./format";

const KEY = "broadpharma-demo-v3-approvals";
const OLD_KEY = "broadpharma-demo-v2-equipment";
const ROLE_KEY = "broadpharma-role";

type State = { products: Product[]; stock: StockEntry[]; sales: Sale[] };

/** Data saved before the approval workflow: every sale had already left the store */
const migrate = (s: State): State => ({
  products: s.products.map((p) => ({ ...p, expDate: p.expDate ?? "" })),
  stock: s.stock.map((e) => ({
    ...e,
    invoiceNo: e.invoiceNo ?? "",
    expDate: e.expDate ?? "",
    brand: e.brand ?? s.products.find((p) => p.id === e.productId)?.brand ?? "",
  })),
  sales: s.sales.map((x) => ({
    ...x,
    stage: x.stage ?? "Approved",
    returnNote: x.returnNote ?? "",
    approvedOn: x.approvedOn ?? x.date,
  })),
});

export type InvoiceData = Pick<
  Sale,
  "invoiceNo" | "vatReceiptNo" | "vatRate" | "subtotal" | "vatAmount" | "total" | "dueDate"
> & { payments: Omit<Payment, "id">[] };

export type SaleRequest = Omit<Sale, "id" | "stage" | "returnNote" | "approvedOn" | "invoiceNo" | "vatReceiptNo" | "payments">;

type Toast = { id: number; text: string; tone: "ok" | "err" };

/** `sales` holds approved sales only, so every report and balance ignores unapproved ones. */
type Store = State & {
  ready: boolean;
  requests: Sale[]; // awaiting invoice or approval
  role: Role;
  setRole: (r: Role) => void;
  /** in the store, minus what is already promised to sales in progress */
  availableOf: (p: Product) => number;
  receiveStock: (e: Omit<StockEntry, "id">, newProduct?: Product) => void;
  updateProduct: (id: string, p: Product) => void;
  // these return an error message, or null when done
  deleteProduct: (id: string) => string | null;
  prepareInvoice: (id: string, inv: InvoiceData) => string | null;
  approveSale: (id: string) => string | null;
  requestSale: (s: SaleRequest) => void;
  returnToFinance: (id: string, note: string) => void;
  addPayment: (saleId: string, p: Omit<Payment, "id">, vatReceiptNo?: string) => void;
  deleteSale: (id: string) => void;
  resetDemo: () => void;
  nextProductId: () => string;
  nextInvoiceNo: (date: string) => string;
  toast: (text: string, tone?: "ok" | "err") => void;
};

const Ctx = createContext<Store | null>(null);

const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>({ products: [], stock: [], sales: [] });
  const [role, setRoleState] = useState<Role>("Admin");
  const [ready, setReady] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastSeq = useRef(0);

  useEffect(() => {
    let loaded: State | null = null;
    try {
      const raw = localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY);
      if (raw) loaded = migrate(JSON.parse(raw));
      const r = localStorage.getItem(ROLE_KEY) as Role | null;
      if (r && ROLES.includes(r)) setRoleState(r);
    } catch {}
    setState(loaded ?? generateSeed(todayISO()));
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {}
  }, [state, ready]);

  const toast = useCallback((text: string, tone: "ok" | "err" = "ok") => {
    const id = ++toastSeq.current;
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  const store = useMemo<Store>(() => {
    const { products } = state;
    const sales = state.sales.filter((s) => s.stage === "Approved");
    const requests = state.sales.filter((s) => s.stage !== "Approved");
    return {
      ...state,
      sales,
      requests,
      ready,
      role,
      setRole: (r) => {
        setRoleState(r);
        try {
          localStorage.setItem(ROLE_KEY, r);
        } catch {}
      },
      availableOf: (p) =>
        p.quantity - requests.filter((x) => x.productId === p.id).reduce((a, x) => a + x.quantity, 0),
      toast,
      nextProductId: () => {
        const max = products.reduce((m, p) => {
          const n = Number(p.id.replace(/\D/g, ""));
          return Number.isFinite(n) ? Math.max(m, n) : m;
        }, 1000);
        return `BP-${max + 1}`;
      },
      nextInvoiceNo: (date: string) => {
        const y = date.slice(0, 4);
        const max = state.sales
          .filter((s) => s.invoiceNo.startsWith(`INV-${y}-`))
          .reduce((m, s) => Math.max(m, Number(s.invoiceNo.split("-")[2]) || 0), 0);
        return `INV-${y}-${String(max + 1).padStart(5, "0")}`;
      },
      receiveStock: (e, newProduct) =>
        setState((s) => ({
          ...s,
          stock: [{ ...e, id: uid("STK") }, ...s.stock],
          products: (newProduct ? [{ ...newProduct, quantity: 0 }, ...s.products] : s.products).map((p) =>
            p.id === e.productId
              ? {
                  ...p,
                  quantity: p.quantity + e.quantity,
                  unitCost: e.unitCost,
                  brand: e.brand,
                  lotNumber: e.lotNumber,
                  expDate: e.expDate,
                  supplier: e.supplier || p.supplier,
                }
              : p
          ),
        })),
      updateProduct: (id, p) =>
        setState((s) => ({
          ...s,
          products: s.products.map((x) => (x.id === id ? p : x)),
          // the ID itself can be edited, so keep history and open requests pointing at the product
          stock: p.id === id ? s.stock : s.stock.map((x) => (x.productId === id ? { ...x, productId: p.id } : x)),
          sales: p.id === id ? s.sales : s.sales.map((x) => (x.productId === id ? { ...x, productId: p.id } : x)),
        })),
      deleteProduct: (id) => {
        if (requests.some((x) => x.productId === id)) return "This item has sales in progress. Approve or cancel them first.";
        setState((s) => ({ ...s, products: s.products.filter((x) => x.id !== id) }));
        return null;
      },
      requestSale: (sale) =>
        setState((s) => ({
          ...s,
          sales: [
            { ...sale, id: uid("S"), stage: "Awaiting invoice", returnNote: "", approvedOn: "", invoiceNo: "", vatReceiptNo: "", payments: [] },
            ...s.sales,
          ],
        })),
      prepareInvoice: (id, inv) => {
        const no = inv.invoiceNo.toLowerCase();
        if (state.sales.some((x) => x.id !== id && x.invoiceNo.toLowerCase() === no)) return "This invoice number is already used";
        setState((s) => ({
          ...s,
          sales: s.sales.map((x) =>
            x.id === id && x.stage === "Awaiting invoice"
              ? {
                  ...x,
                  ...inv,
                  payments: inv.payments.map((p) => ({ ...p, id: uid("PAY") })),
                  stage: "Awaiting approval",
                  returnNote: "",
                }
              : x
          ),
        }));
        return null;
      },
      returnToFinance: (id, note) =>
        setState((s) => ({
          ...s,
          sales: s.sales.map((x) =>
            x.id === id && x.stage === "Awaiting approval" ? { ...x, stage: "Awaiting invoice", returnNote: note } : x
          ),
        })),
      approveSale: (id) => {
        const check = (s: State) => {
          const sale = s.sales.find((x) => x.id === id);
          if (!sale || sale.stage !== "Awaiting approval") return "This sale is not waiting for approval";
          const p = s.products.find((x) => x.id === sale.productId);
          if (!p) return "The item no longer exists in the store";
          if (p.quantity < sale.quantity) return `Only ${p.quantity} ${p.unit} left in the store`;
          return null;
        };
        const err = check(state);
        if (err) return err;
        setState((s) => {
          if (check(s)) return s; // e.g. double click: never deduct twice
          const sale = s.sales.find((x) => x.id === id)!;
          const product = s.products.find((x) => x.id === sale.productId)!;
          return {
            ...s,
            sales: s.sales.map((x) =>
              x.id === id ? { ...x, stage: "Approved", approvedOn: todayISO(), unitCost: product.unitCost } : x
            ),
            products: s.products.map((p) => (p.id === product.id ? { ...p, quantity: p.quantity - sale.quantity } : p)),
          };
        });
        return null;
      },
      addPayment: (saleId, pay, vatReceiptNo) =>
        setState((s) => ({
          ...s,
          sales: s.sales.map((x) =>
            x.id === saleId
              ? {
                  ...x,
                  vatReceiptNo: vatReceiptNo || x.vatReceiptNo,
                  payments: [...x.payments, { ...pay, amount: round2(pay.amount), id: uid("PAY") }],
                }
              : x
          ),
        })),
      deleteSale: (id) =>
        setState((s) => {
          const sale = s.sales.find((x) => x.id === id);
          return {
            ...s,
            sales: s.sales.filter((x) => x.id !== id),
            // only approved sales ever left the store
            products:
              sale?.stage === "Approved"
                ? s.products.map((p) => (p.id === sale.productId ? { ...p, quantity: p.quantity + sale.quantity } : p))
                : s.products,
          };
        }),
      resetDemo: () => {
        setState(generateSeed(todayISO()));
      },
    };
  }, [state, ready, role, toast]);

  return (
    <Ctx.Provider value={store}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-lg px-4 py-3 text-sm font-medium text-white shadow-lg ${
              t.tone === "ok" ? "bg-brand-800" : "bg-red-600"
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be used inside StoreProvider");
  return s;
}
