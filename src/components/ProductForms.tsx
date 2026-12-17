"use client";

import { useEffect, useState } from "react";
import { Field, Modal, Section } from "./ui";
import { useStore } from "@/lib/store";
import { CATEGORIES, CONDITIONS, EQUIPMENT_TYPES, UNITS, type Category, type Product } from "@/lib/types";
import { EMPTY_PRODUCT } from "@/lib/seed";
import { money, round2, todayISO } from "@/lib/format";

const NEW_ITEM = "__new__";

/** Edit item details. New items and new stock both come in through ReceiveStockModal. */
export function ProductFormModal({ onClose, editing }: { onClose: () => void; editing: Product | null }) {
  const { products, updateProduct, toast } = useStore();
  const [p, setP] = useState<Product>(EMPTY_PRODUCT(todayISO()));
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!editing) return;
    setErrors({});
    setP({ ...editing });
  }, [editing]);

  if (!editing) return null;

  const set = <K extends keyof Product>(k: K, v: Product[K]) => setP((x) => ({ ...x, [k]: v }));
  const num = (v: string) => (v === "" ? 0 : Number(v));

  const margin = p.unitCost > 0 ? ((p.sellingPrice - p.unitCost) / p.unitCost) * 100 : 0;

  const save = () => {
    const e: Record<string, string> = {};
    const id = p.id.trim().toUpperCase();
    if (!id) e.id = "Product ID is required";
    else if (products.some((x) => x.id.toUpperCase() === id && x.id !== editing.id)) e.id = "This ID is already used by another product";
    if (!p.name.trim()) e.name = "Product name is required";
    if (p.unitCost <= 0) e.unitCost = "Enter the purchase cost";
    if (p.sellingPrice <= 0) e.sellingPrice = "Enter a selling price";
    if (p.warrantyMonths < 0) e.warrantyMonths = "Warranty cannot be negative";
    setErrors(e);
    if (Object.keys(e).length) return;

    const clean: Product = { ...p, id, unitCost: round2(p.unitCost), sellingPrice: round2(p.sellingPrice) };
    updateProduct(editing.id, clean);
    toast(`${clean.name} updated`);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title="Edit product"
      subtitle={`${editing.id} · ${editing.name}`}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={save}>Save changes</button>
        </>
      }
    >
      <Section title="Identification">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Product ID *" error={errors.id} hint="Unique code">
            <input className="input font-mono" value={p.id} onChange={(e) => set("id", e.target.value)} />
          </Field>
          <Field label="Product name *" error={errors.name} className="sm:col-span-2">
            <input className="input" placeholder="e.g. Multiparameter Patient Monitor" value={p.name} onChange={(e) => set("name", e.target.value)} />
          </Field>
          <Field label="Brand / manufacturer">
            <input className="input" value={p.brand} onChange={(e) => set("brand", e.target.value)} />
          </Field>
          <Field label="Model number">
            <input className="input font-mono" placeholder="e.g. PM-12" value={p.model} onChange={(e) => set("model", e.target.value)} />
          </Field>
          <Field label="Category">
            <select className="input" value={p.category} onChange={(e) => set("category", e.target.value as Category)}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Equipment type">
            <select className="input" value={p.type} onChange={(e) => set("type", e.target.value)}>
              {EQUIPMENT_TYPES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Key specifications" className="sm:col-span-2">
            <input className="input" placeholder="e.g. 220V · 500 W · 15&quot; touchscreen" value={p.specs} onChange={(e) => set("specs", e.target.value)} />
          </Field>
          <Field label="Country of origin">
            <input className="input" value={p.origin} onChange={(e) => set("origin", e.target.value)} />
          </Field>
          <Field label="Supplier" className="sm:col-span-2">
            <input className="input" value={p.supplier} onChange={(e) => set("supplier", e.target.value)} />
          </Field>
        </div>
      </Section>

      <Section title="Stock & pricing (ETB)">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label="Quantity in store" hint="Use Receive stock to add">
            <input type="number" className="input num" disabled value={p.quantity} />
          </Field>
          <Field label="Unit">
            <select className="input" value={p.unit} onChange={(e) => set("unit", e.target.value)}>
              {UNITS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Landed unit cost *" error={errors.unitCost} hint="Purchase + freight + duty">
            <input type="number" min={0} step="0.01" className="input num" value={p.unitCost || ""} onChange={(e) => set("unitCost", num(e.target.value))} />
          </Field>
          <Field
            label="Selling price *"
            error={errors.sellingPrice}
            hint={p.unitCost > 0 && p.sellingPrice > 0 ? `Margin ${margin.toFixed(1)}%` : undefined}
          >
            <input type="number" min={0} step="0.01" className="input num" value={p.sellingPrice || ""} onChange={(e) => set("sellingPrice", num(e.target.value))} />
          </Field>
          <Field label="Reorder level" hint="Alert when stock falls to this">
            <input type="number" min={0} className="input num" value={p.reorderLevel || ""} onChange={(e) => set("reorderLevel", num(e.target.value))} />
          </Field>
          <Field label="Latest batch number">
            <input className="input font-mono" value={p.lotNumber} onChange={(e) => set("lotNumber", e.target.value)} />
          </Field>
          <Field label="Exp. date" hint="Empty = does not expire">
            <input type="date" className="input" value={p.expDate} onChange={(e) => set("expDate", e.target.value)} />
          </Field>
          <div className="col-span-1 flex items-end">
            <div className="w-full rounded-lg bg-brand-50 px-3 py-2 text-sm">
              <span className="text-[var(--ink-2)]">Stock value at cost: </span>
              <span className="num font-semibold text-brand-900">{money(p.quantity * p.unitCost)}</span>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Dates, warranty & handling" className="mb-0">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label="Date added">
            <input type="date" className="input" value={p.dateAdded} onChange={(e) => set("dateAdded", e.target.value)} />
          </Field>
          <Field label="Manufacture date">
            <input type="date" className="input" value={p.manufactureDate} onChange={(e) => set("manufactureDate", e.target.value)} />
          </Field>
          <Field label="Warranty (months)" error={errors.warrantyMonths}>
            <select className="input" value={p.warrantyMonths} onChange={(e) => set("warrantyMonths", Number(e.target.value))}>
              {[0, 6, 12, 18, 24, 36, 60].map((m) => <option key={m} value={m}>{m === 0 ? "No warranty" : `${m} months`}</option>)}
            </select>
          </Field>
          <Field label="Condition">
            <select className="input" value={p.condition} onChange={(e) => set("condition", e.target.value)}>
              {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Warehouse location" className="col-span-2">
            <input className="input" value={p.location} onChange={(e) => set("location", e.target.value)} />
          </Field>
          <label className="col-span-2 flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={p.requiresInstallation} onChange={(e) => set("requiresInstallation", e.target.checked)} />
            Requires on-site installation &amp; training
          </label>
          <Field label="Notes" className="col-span-2 sm:col-span-4">
            <textarea className="input" rows={2} value={p.notes} onChange={(e) => set("notes", e.target.value)} />
          </Field>
        </div>
      </Section>
    </Modal>
  );
}

type ReceiveTarget = Product | "pick" | null;

/** Goods coming in. Pass a product to preselect it, or "pick" to choose an item or register a new one. */
export function ReceiveStockModal({ target, onClose }: { target: ReceiveTarget; onClose: () => void }) {
  const { products, receiveStock, nextProductId, toast } = useStore();
  const blank = (p?: Product) => ({
    date: todayISO(),
    invoiceNo: "",
    itemId: p?.id ?? "",
    newName: "",
    category: CATEGORIES[0] as Category,
    quantity: 0,
    unitCost: p?.unitCost ?? 0,
    sellingPrice: p?.sellingPrice ?? 0,
    brand: p?.brand ?? "",
    batch: "",
    expDate: "",
    noExpiry: false,
    supplier: p?.supplier ?? "",
    note: "",
  });
  const [f, setF] = useState(() => blank());
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!target) return;
    setF(blank(target === "pick" ? undefined : target));
    setErrors({});
  }, [target]);

  if (!target) return null;

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const isNew = f.itemId === NEW_ITEM;
  const product = products.find((p) => p.id === f.itemId);

  const pickItem = (id: string) => {
    const p = products.find((x) => x.id === id);
    setF((x) => ({
      ...x,
      itemId: id,
      unitCost: p?.unitCost ?? 0,
      sellingPrice: p?.sellingPrice ?? 0,
      brand: p?.brand ?? "",
      supplier: p?.supplier ?? "",
    }));
  };

  const save = () => {
    const e: Record<string, string> = {};
    const name = f.newName.trim();
    if (!f.date) e.date = "Enter the date received";
    if (!f.invoiceNo.trim()) e.invoiceNo = "Invoice number is required";
    if (!isNew && !product) e.itemId = "Select an item";
    if (isNew && !name) e.newName = "Enter the item name";
    else if (isNew && products.some((p) => p.name.toLowerCase() === name.toLowerCase() && p.brand.toLowerCase() === f.brand.trim().toLowerCase()))
      e.newName = "Already in the store. Select it from the item list";
    if (f.quantity <= 0) e.quantity = "Enter the quantity received";
    if (f.unitCost <= 0) e.unitCost = "Enter the price";
    if (isNew && f.sellingPrice <= 0) e.sellingPrice = "Enter a selling price";
    if (!f.brand.trim()) e.brand = "Brand is required";
    if (!f.batch.trim()) e.batch = "Batch number is required";
    if (!f.noExpiry && !f.expDate) e.expDate = "Enter the date, or tick 'Does not expire'";
    else if (!f.noExpiry && f.expDate <= f.date) e.expDate = "Already expired on the date received";
    setErrors(e);
    if (Object.keys(e).length) return;

    const id = product?.id ?? nextProductId();
    receiveStock(
      {
        productId: id,
        quantity: f.quantity,
        unitCost: round2(f.unitCost),
        date: f.date,
        invoiceNo: f.invoiceNo.trim(),
        brand: f.brand.trim(),
        lotNumber: f.batch.trim(),
        expDate: f.noExpiry ? "" : f.expDate,
        supplier: f.supplier.trim(),
        note: f.note.trim() || (isNew ? "Opening stock" : "Delivery"),
      },
      isNew
        ? { ...EMPTY_PRODUCT(f.date), id, name, category: f.category, sellingPrice: round2(f.sellingPrice) }
        : undefined
    );
    toast(`Received ${f.quantity} × ${product?.name ?? name}`);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title="Receive stock"
      subtitle="Register a product or machine brought to the store"
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={save}>Add to store</button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Field label="Date received *" error={errors.date}>
          <input type="date" className="input" value={f.date} onChange={(e) => set("date", e.target.value)} />
        </Field>
        <Field label="Invoice number *" error={errors.invoiceNo} hint="From the supplier">
          <input className="input font-mono" value={f.invoiceNo} onChange={(e) => set("invoiceNo", e.target.value)} />
        </Field>
        <Field label="Item *" error={errors.itemId} className="col-span-2">
          <select className="input" value={f.itemId} onChange={(e) => pickItem(e.target.value)}>
            <option value="">Select item…</option>
            <option value={NEW_ITEM}>+ New item, not in the store yet</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.id} · {p.name} ({p.quantity} {p.unit})</option>
            ))}
          </select>
        </Field>
        {isNew && (
          <>
            <Field label="New item name *" error={errors.newName} className="col-span-2">
              <input className="input" value={f.newName} onChange={(e) => set("newName", e.target.value)} />
            </Field>
            <Field label="Category">
              <select className="input" value={f.category} onChange={(e) => set("category", e.target.value as Category)}>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Selling price (ETB) *" error={errors.sellingPrice}>
              <input type="number" min={0} step="0.01" className="input num" value={f.sellingPrice || ""} onChange={(e) => set("sellingPrice", Number(e.target.value))} />
            </Field>
          </>
        )}
        <Field label="Quantity *" error={errors.quantity}>
          <input type="number" min={1} className="input num" value={f.quantity || ""} onChange={(e) => set("quantity", Number(e.target.value))} />
        </Field>
        <Field label="Price / unit (ETB) *" error={errors.unitCost} hint="What you paid">
          <input type="number" min={0} step="0.01" className="input num" value={f.unitCost || ""} onChange={(e) => set("unitCost", Number(e.target.value))} />
        </Field>
        <Field label="Brand *" error={errors.brand}>
          <input className="input" value={f.brand} onChange={(e) => set("brand", e.target.value)} />
        </Field>
        <Field label="Batch number *" error={errors.batch}>
          <input className="input font-mono" value={f.batch} onChange={(e) => set("batch", e.target.value)} />
        </Field>
        <Field label={f.noExpiry ? "Exp. date" : "Exp. date *"} error={errors.expDate}>
          <input type="date" className="input disabled:opacity-50" disabled={f.noExpiry} value={f.noExpiry ? "" : f.expDate} onChange={(e) => set("expDate", e.target.value)} />
        </Field>
        <label className="flex items-center gap-2 self-start pt-7 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={f.noExpiry} onChange={(e) => set("noExpiry", e.target.checked)} />
          Does not expire
        </label>
        <Field label="Supplier">
          <input className="input" value={f.supplier} onChange={(e) => set("supplier", e.target.value)} />
        </Field>
        <Field label="Note">
          <input className="input" value={f.note} onChange={(e) => set("note", e.target.value)} />
        </Field>
      </div>
      <div className="mt-4 rounded-lg bg-brand-50 px-3 py-2 text-sm text-[var(--ink-2)]">
        New stock level: <b className="num text-brand-900">{(product?.quantity ?? 0) + f.quantity}</b> · Purchase value:{" "}
        <b className="num text-brand-900">{money(f.quantity * f.unitCost)}</b>
      </div>
    </Modal>
  );
}
