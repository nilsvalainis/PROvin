"use client";

import { useState } from "react";
import { Btn, Chips, Field, Gh, Grp, Icon, Row, SearchBox, Segments, Sheet, StateBox, cx, iosStyles as s, useSheetInline } from "@/components/admin/ios/ui";
import type { ListingPeekTopicId } from "@/lib/listing-peek-comment-presets";
import {
  LISTING_PEEK_LABEL_MAX,
  LISTING_PEEK_PHRASE_MAX,
  searchListingPeekLibrary,
  type ListingPeekLibrary,
  type ListingPeekLibraryPhrase,
} from "@/lib/listing-peek-library";
import q from "./quick-eval.module.css";

type Edit = { topic: ListingPeekTopicId; phrase: ListingPeekLibraryPhrase | null; label: string; text: string };

async function save(url: string, method: "POST" | "PUT" | "DELETE", body?: unknown): Promise<string | null> {
  try {
    const res = await fetch(url, {
      method,
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as { details?: string[] };
    return data.details?.length ? data.details.join(" ") : "Neizdevās saglabāt. Mēģini vēlreiz.";
  } catch {
    return "Nav savienojuma. Mēģini vēlreiz.";
  }
}

const API = "/api/admin/message-templates";

/** «Teikumi»: pieskāriens ieliek tekstā, otrs izņem. Zīmulis labo pašu šablonu. */
export function QuickEvalPhrases({
  library,
  text,
  initialTopic,
  onToggle,
  onChanged,
  onClose,
}: {
  library: ListingPeekLibrary;
  text: string;
  /** Tēma, ko atvēra no atbildes kartītes. */
  initialTopic?: ListingPeekTopicId;
  onToggle: (sentence: string) => void;
  /** Šablons saglabāts - lapai jāpārlasa bibliotēka. */
  onChanged: () => void;
  onClose: () => void;
}) {
  const [topic, setTopic] = useState<ListingPeekTopicId>(initialTopic ?? library.topics[0]!.id);
  const [query, setQuery] = useState("");
  const [edit, setEdit] = useState<Edit | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const inline = useSheetInline();
  const searching = Boolean(query.trim());
  const shown = searching ? searchListingPeekLibrary(library, query) : library.topics.filter((t) => t.id === topic);

  async function run(job: Promise<string | null>) {
    if (busy) return;
    setBusy(true);
    setErr("");
    const e = await job;
    setBusy(false);
    if (e) return setErr(e);
    setEdit(null);
    onChanged();
  }

  if (edit) {
    const p = edit.phrase;
    const url = p ? `${API}/${encodeURIComponent(p.templateId)}` : API;
    const dirty = !p || edit.text.trim() !== p.text || edit.label.trim() !== p.label;
    return (
      // `key`: katrai lapai savs ieraksts telefona «atpakaļ» vēsturē.
      <Sheet
        key="labot"
        open
        title={p ? "Labot teikumu" : "Jauns teikums"}
        left="Atpakaļ"
        onClose={() => {
          setErr("");
          setEdit(null);
        }}
        footer={
          <Btn
            disabled={busy || !dirty || !edit.text.trim() || !edit.label.trim()}
            onClick={() =>
              void run(
                p
                  ? save(url, "PUT", { body: edit.text.trim(), ...(p.custom ? { label: edit.label.trim() } : {}) })
                  : save(url, "POST", { topic: edit.topic, label: edit.label.trim(), body: edit.text.trim() }),
              )
            }
          >
            {busy ? "Saglabā…" : "Saglabāt"}
          </Btn>
        }
      >
        {p ? null : <Chips label="Tēma" value={edit.topic} onChange={(id) => setEdit({ ...edit, topic: id })} items={library.topics.map((t) => ({ id: t.id, label: t.title }))} />}
        <Grp>
          {p && !p.custom ? (
            <Row tt={p.label} />
          ) : (
            <Field label="Nosaukums" value={edit.label} onChange={(label) => setEdit({ ...edit, label })} maxLength={LISTING_PEEK_LABEL_MAX} />
          )}
          <label className={cx(q.area, q.line2)}>
            <span>Teksts</span>
            <textarea value={edit.text} rows={6} maxLength={LISTING_PEEK_PHRASE_MAX} onChange={(e) => setEdit({ ...edit, text: e.target.value })} />
          </label>
        </Grp>
        {err ? (
          <p className={q.err} role="alert">
            {err}
          </p>
        ) : null}
        {p?.custom ? (
          <Grp>
            <Row tt="Dzēst teikumu" disabled={busy} onClick={() => void run(save(url, "DELETE"))} data="dzest-teikumu" />
          </Grp>
        ) : p?.edited ? (
          <Grp>
            <Row tt="Atjaunot sākotnējo" disabled={busy} onClick={() => void run(save(`${url}/reset`, "POST"))} data="atjaunot-teikumu" />
          </Grp>
        ) : null}
      </Sheet>
    );
  }

  return (
    <Sheet key="saraksts" open title="Teikumi" left={inline ? "Aizvērt" : undefined} onClose={onClose} footer={inline ? undefined : <Btn onClick={onClose}>Gatavs</Btn>}>
      <SearchBox value={query} onChange={setQuery} placeholder="Meklēt teikumu" />
      {searching || (inline && initialTopic) ? null : (
        <Chips
          label="Tēma"
          value={topic}
          onChange={setTopic}
          items={library.topics.map((t) => ({ id: t.id, label: t.title, count: t.phrases.filter((p) => text.includes(p.text)).length || undefined }))}
        />
      )}
      {shown.length === 0 ? <StateBox kind="empty" title="Nekas nav atrasts" /> : null}
      {shown.map((t) => (
        <div key={t.id}>
          {searching ? <Gh>{t.title}</Gh> : null}
          <Grp>
            {t.phrases.map((p) => (
              <div key={p.templateId} className={q.phrase} data-qe-phrase={p.id}>
                <button type="button" className={s.row} aria-pressed={text.includes(p.text)} onClick={() => onToggle(p.text)}>
                  <span className={s.main}>
                    <span className={s.tt}>{p.label}</span>
                    <span className={cx(s.sb, q.clamp)}>{p.text}</span>
                  </span>
                  {text.includes(p.text) ? <span className={s.ck} aria-hidden /> : null}
                </button>
                <button type="button" className={q.phraseEdit} aria-label={`Labot teikumu: ${p.label}`} onClick={() => setEdit({ topic: t.id, phrase: p, label: p.label, text: p.text })}>
                  <Icon name="edit" size={20} />
                </button>
              </div>
            ))}
          </Grp>
        </div>
      ))}
      <Grp>
        <Row tt="Pievienot savu" onClick={() => setEdit({ topic, phrase: null, label: "", text: "" })} data="pievienot-teikumu" />
      </Grp>
    </Sheet>
  );
}

/** «Ģenerēt ar norādēm»: piezīmes un modelis vai teksts bez AI. */
export function QuickEvalNotes({ onGenerate, onPlain, onClose }: { onGenerate: (notes: string, tier: "gemini-flash" | "pro") => void; onPlain: () => void; onClose: () => void }) {
  const [notes, setNotes] = useState("");
  const [tier, setTier] = useState<"gemini-flash" | "pro">("gemini-flash");
  return (
    <Sheet
      open
      title="Ģenerēt ar norādēm"
      onClose={onClose}
      footer={
        <>
          <Btn onClick={() => onGenerate(notes.trim(), tier)}>Ģenerēt</Btn>
          <Btn sec onClick={onPlain}>
            No signāliem, bez AI
          </Btn>
        </>
      }
    >
      <Grp>
        <label className={q.area}>
          <span>Piezīmes</span>
          <textarea value={notes} rows={4} onChange={(e) => setNotes(e.target.value)} />
        </label>
      </Grp>
      <Segments
        label="Modelis"
        value={tier}
        onChange={setTier}
        items={[
          { id: "gemini-flash" as const, label: "Flash" },
          { id: "pro" as const, label: "Pro" },
        ]}
      />
    </Sheet>
  );
}
