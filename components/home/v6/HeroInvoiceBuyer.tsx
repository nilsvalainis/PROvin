"use client";

import { useId } from "react";
import type { HeroInvoiceCopy } from "@/lib/home-hero-v6-copy";
import type { HeroBuyerType, HeroCompanyErrors, HeroCompanyFields } from "@/lib/hero-invoice-buyer";
import styles from "./hero-v6.module.css";

type Props = {
  copy: HeroInvoiceCopy;
  type: HeroBuyerType;
  onTypeChange: (type: HeroBuyerType) => void;
  fields: HeroCompanyFields;
  errors: HeroCompanyErrors;
  onFieldChange: (key: keyof HeroCompanyFields, value: string) => void;
};

/** Rēķina saņēmējs pirms apmaksas: segmentēts «Privātpersona / Uzņēmums» + uzņēmuma lauki (makets 7A). */
export function HeroInvoiceBuyer({ copy, type, onTypeChange, fields, errors, onFieldChange }: Props) {
  const uid = useId();
  const company = type === "company";
  const input = (key: keyof HeroCompanyFields, label: string, extra?: { autoComplete?: string; error?: string }) => (
    <div className={styles.invField}>
      <label htmlFor={`${uid}-f-${key}`} className={styles.invFieldLabel}>
        {label}
      </label>
      <input
        id={`${uid}-f-${key}`}
        type="text"
        name={`company-${key}`}
        className={`${styles.input} ${styles.invInput}${extra?.error ? ` ${styles.inputError}` : ""}`}
        value={fields[key]}
        onChange={(e) => onFieldChange(key, e.target.value)}
        aria-invalid={extra?.error ? true : undefined}
        aria-describedby={extra?.error ? `${uid}-${key}` : undefined}
        autoComplete={extra?.autoComplete ?? "off"}
      />
      {extra?.error ? (
        <p id={`${uid}-${key}`} className={styles.fieldError}>
          {extra.error}
        </p>
      ) : null}
    </div>
  );
  return (
    <div className={styles.inv} data-invoice-buyer={type}>
      <span className={styles.invLabel}>{copy.label}</span>
      <div className={styles.invSeg} role="radiogroup" aria-label={copy.label}>
        {(["person", "company"] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={type === id}
            className={`${styles.invSegBtn}${type === id ? ` ${styles.invSegOn}` : ""}`}
            onClick={() => onTypeChange(id)}
            data-invoice-type={id}
          >
            {id === "person" ? copy.person : copy.company}
          </button>
        ))}
      </div>
      {company ? (
        <div className={styles.invFields} data-invoice-company-fields>
          {input("name", copy.companyName, { autoComplete: "organization", error: errors.name })}
          {input("reg", copy.companyReg, { error: errors.reg })}
          {input("address", copy.companyAddress, { autoComplete: "street-address", error: errors.address })}
          {input("vat", copy.companyVat)}
          <p className={styles.invHint}>{copy.hint}</p>
        </div>
      ) : null}
    </div>
  );
}
