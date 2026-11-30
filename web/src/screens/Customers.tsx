import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../api/client.ts";
import { readThrough } from "../api/offline.ts";
import type { Customer, Lang } from "../api/types.ts";
import { useI18n } from "../i18n/index.tsx";
import { GOVERNORATES } from "../i18n/governorates.ts";
import {
  EmptyState,
  SearchField,
  Sheet,
  Skeleton,
  TextField,
  Toast,
} from "../ui/components.tsx";
import { IconCustomers, IconPlus } from "../ui/icons.tsx";

const blank = (): Partial<Customer> => ({
  name_ar: "",
  name_en: "",
  phone: "",
  address: "",
  governorate: "",
  customer_type: "individual",
  tax_registration_number: "",
  preferred_document_language: "ar",
});

export default function Customers() {
  const { t, pick, lang } = useI18n();
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<
    { id: string; customer: Partial<Customer> } | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const isNew = editing !== null && !customers?.some((c) => c.id === editing.id);

  const load = useCallback(() => {
    readThrough("customers", () => api.listCustomers())
      .then((r) => setCustomers(r.value))
      .catch(() => setCustomers([]));
  }, []);

  useEffect(load, [load]);

  const shown = (customers ?? []).filter((customer) => {
    if (!query.trim()) return true;
    const needle = query.trim().toLowerCase();
    return [customer.name_ar, customer.name_en, customer.phone]
      .some((value) => (value ?? "").toLowerCase().includes(needle));
  });

  async function save() {
    if (!editing) return;
    const c = editing.customer;
    if (c.customer_type === "business" && !c.tax_registration_number?.trim()) {
      setError(t.customers.taxNumberRequired);
      return;
    }
    try {
      await api.saveCustomer(editing.id, c);
      setEditing(null);
      setError(null);
      load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : t.errors.generic);
    }
  }

  return (
    <>
      <div className="row wrap">
        <h2 className="section-title grow">{t.customers.title}</h2>
        <button
          type="button"
          className="btn primary"
          onClick={() => setEditing({ id: crypto.randomUUID(), customer: blank() })}
        >
          <IconPlus size={18} />
          {t.customers.newCustomer}
        </button>
      </div>

      <div className="card">
        <SearchField value={query} onChange={setQuery} placeholder={t.customers.searchPlaceholder} />
      </div>

      {customers === null ? <Skeleton rows={5} /> : shown.length === 0
        ? (
          <EmptyState
            glyph={<IconCustomers size={24} />}
            message={query.trim() ? t.common.noMatches : t.customers.empty}
            action={query.trim() ? undefined : (
              <button
                type="button"
                className="btn primary"
                onClick={() => setEditing({ id: crypto.randomUUID(), customer: blank() })}
              >
                <IconPlus size={18} />
                {t.customers.newCustomer}
              </button>
            )}
          />
        )
        : (
          <div className="list">
            {shown.map((customer) => (
              <button
                key={customer.id}
                type="button"
                className="entry"
                onClick={() => setEditing({ id: customer.id, customer: { ...customer } })}
              >
                <div className="grow">
                  <div className="title" dir="auto">{pick(customer.name_ar, customer.name_en)}</div>
                  <div className="meta ltr">{customer.phone ?? ""}</div>
                </div>
                <span className="pill">
                  {customer.customer_type === "business"
                    ? t.customers.typeBusiness
                    : t.customers.typeIndividual}
                </span>
              </button>
            ))}
          </div>
        )}

      {error ? <Toast message={error} tone="bad" onDone={() => setError(null)} /> : null}

      <Sheet
        open={editing !== null}
        title={isNew ? t.customers.newCustomer : t.customers.editCustomer}
        onClose={() => setEditing(null)}
      >
        {editing
          ? (
          <>
            <div style={{ display: "grid", gap: 10 }}>
              <TextField
                label={t.customers.nameAr}
                value={editing.customer.name_ar ?? ""}
                onChange={(value) =>
                  setEditing({
                    ...editing,
                    customer: { ...editing.customer, name_ar: value },
                  })}
              />
              <TextField
                label={t.customers.nameEn}
                value={editing.customer.name_en ?? ""}
                onChange={(value) =>
                  setEditing({
                    ...editing,
                    customer: { ...editing.customer, name_en: value },
                  })}
              />
              <TextField
                label={t.customers.phone}
                value={editing.customer.phone ?? ""}
                dir="ltr"
                onChange={(value) =>
                  setEditing({ ...editing, customer: { ...editing.customer, phone: value } })}
              />
              <TextField
                label={t.customers.address}
                value={editing.customer.address ?? ""}
                multiline
                onChange={(value) =>
                  setEditing({
                    ...editing,
                    customer: { ...editing.customer, address: value },
                  })}
              />

              <div>
                <label htmlFor="gov">{t.customers.governorate}</label>
                <select
                  id="gov"
                  value={editing.customer.governorate ?? ""}
                  onChange={(event) =>
                    setEditing({
                      ...editing,
                      customer: { ...editing.customer, governorate: event.target.value },
                    })}
                >
                  <option value="">{t.common.none}</option>
                  {GOVERNORATES.map((g) => (
                    <option key={g.code} value={g.code}>{g[lang]}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ctype">{t.customers.type}</label>
                <select
                  id="ctype"
                  value={editing.customer.customer_type ?? "individual"}
                  onChange={(event) =>
                    setEditing({
                      ...editing,
                      customer: {
                        ...editing.customer,
                        customer_type: event.target.value as "business" | "individual",
                      },
                    })}
                >
                  <option value="individual">{t.customers.typeIndividual}</option>
                  <option value="business">{t.customers.typeBusiness}</option>
                </select>
              </div>

              {editing.customer.customer_type === "business"
                ? (
                  <TextField
                    label={t.customers.taxNumber}
                    value={editing.customer.tax_registration_number ?? ""}
                    dir="ltr"
                    onChange={(value) =>
                      setEditing({
                        ...editing,
                        customer: {
                          ...editing.customer,
                          tax_registration_number: value,
                        },
                      })}
                  />
                )
                : null}

              <div>
                <label htmlFor="plang">{t.customers.preferredLanguage}</label>
                <select
                  id="plang"
                  value={editing.customer.preferred_document_language ?? "ar"}
                  onChange={(event) =>
                    setEditing({
                      ...editing,
                      customer: {
                        ...editing.customer,
                        preferred_document_language: event.target.value as Lang,
                      },
                    })}
                >
                  <option value="ar">العربية</option>
                  <option value="en">English</option>
                </select>
              </div>
            </div>

            <div className="actions">
              <button type="button" className="btn" onClick={() => setEditing(null)}>
                {t.common.cancel}
              </button>
              <button type="button" className="btn primary" onClick={save}>
                {t.common.save}
              </button>
            </div>
          </>
          )
          : null}
      </Sheet>
    </>
  );
}
