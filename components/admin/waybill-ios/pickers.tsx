"use client";

import { useEffect, useMemo, useState } from "react";
import { dzintarzemeAcceptedCars, filterWaybillTradeCars, type WaybillTradeCar } from "@/lib/iriss-waybill-trade-cars";
import { searchMatches } from "@/lib/iriss-waybill-ios";
import type { WaybillMobileCar } from "@/lib/iriss-waybill-mobile-form";
import {
  fetchAddresses,
  fetchMakeModels,
  fetchMakes,
  fetchModelMatch,
  pushRecent,
  readRecents,
  type AddrNode,
  type CatalogBase,
  type ModelChoice,
  type Opt,
} from "./catalog";
import type { IosAddress } from "./formState";
import { Btn, Gh, Grp, Nav, Row, SearchBox, styles as s } from "./ui";

function Page({ title, left = "Atpakaļ", onBack, children }: { title: string; left?: string; onBack: () => void; children: React.ReactNode }) {
  return (
    <>
      <Nav title={title} left={left} onLeft={onBack} />
      <div className={`${s.scroll} ${s.scrollPad}`}>{children}</div>
    </>
  );
}

const Empty = ({ text = "Nekas nav atrasts. Pārbaudi, kā uzrakstīts." }: { text?: string }) => <p className={s.fn} style={{ marginTop: 0 }}>{text}</p>;

/* ---- auto no saraksta ---- */
export function carSub(c: WaybillTradeCar): string {
  return [c.vin, c.year].filter(Boolean).join(" · ");
}

export function CarsView({
  cars,
  isB192,
  fromAutoparks,
  onPick,
  onBack,
  onOther,
}: {
  cars: WaybillTradeCar[] | null;
  isB192: boolean;
  fromAutoparks: boolean;
  onPick: (c: WaybillMobileCar) => void;
  onBack: () => void;
  onOther: () => void;
}) {
  const [q, setQ] = useState("");
  const list = useMemo(() => (cars ? (isB192 ? dzintarzemeAcceptedCars(cars) : cars) : null), [cars, isB192]);
  const shown = list ? filterWaybillTradeCars(list, q) : [];
  return (
    <Page title={isB192 ? "Dzintarzeme Auto" : "Auto no saraksta"} onBack={onBack}>
      <SearchBox value={q} onChange={setQ} placeholder="Marka, modelis vai VIN" autoFocus />
      {list === null ? <p className={s.pdfNote}>Ielādē...</p> : null}
      {list !== null && shown.length === 0 ? (
        list.length === 0 ? (
          <>
            <Empty text={isB192 ? "Šobrīd nav tirdzniecībā pieņemts neviens Dzintarzeme Auto auto." : "Nav tirdzniecībā pieņemto auto."} />
            <Grp>
              <Row tt="Cits auto" sb="Ieraksti marku un modeli" act chv onClick={onOther} />
            </Grp>
          </>
        ) : (
          <Empty />
        )
      ) : null}
      {shown.length ? (
        <Grp>
          {shown.map((c) => (
            <Row
              key={c.id || c.vin || c.brandModel}
              tt={c.brandModel || "Auto"}
              sb={carSub(c)}
              end={c.accepted ? "Pieņemts" : c.statusLabel || undefined}
              onClick={() => onPick({ id: c.id, brandModel: c.brandModel, vin: c.vin, accepted: c.accepted === true, owner: c.owner })}
            />
          ))}
        </Grp>
      ) : null}
      {fromAutoparks && list?.length ? <p className={s.fn} style={{ marginTop: 0 }}>CSDD reģistrs vēl nav nolasīts, saraksts ir no Autoparka.</p> : null}
    </Page>
  );
}

/* ---- marka un modelis ---- */
export type ModelPick = { text: string; makeId?: string; modelId?: string };

export function ModelsView({
  base,
  title = "Marka un modelis",
  onPick,
  onBack,
  onBrand,
}: {
  base: CatalogBase | null;
  title?: string;
  onPick: (m: ModelPick) => void;
  onBack: () => void;
  onBrand: (make: Opt) => void;
}) {
  const [q, setQ] = useState("");
  const [match, setMatch] = useState<{ q: string; choices: ModelChoice[]; failed: boolean } | null>(null);
  const [recents] = useState(() => (typeof window === "undefined" ? { models: [], addresses: [] } : readRecents()));
  const query = q.trim();

  useEffect(() => {
    if (!query || !base?.ready) {
      setMatch(null);
      return;
    }
    let off = false;
    const t = window.setTimeout(() => {
      void fetchModelMatch(query).then((m) => {
        if (off) return;
        if (!m) return setMatch({ q: query, choices: [], failed: true });
        const choices = m.status === "sure" && m.choice ? [m.choice] : m.status === "choose" ? m.candidates : [];
        setMatch({ q: query, choices, failed: false });
      });
    }, 250);
    return () => {
      off = true;
      window.clearTimeout(t);
    };
  }, [query, base?.ready]);

  // Bez meklēšanas tikai nolasītās markas; meklē visās (CSDD sarakstā to ir vairāk nekā 5000).
  const [found, setFound] = useState<{ q: string; list: Opt[] } | null>(null);
  useEffect(() => {
    if (!query || !base?.ready) return setFound(null);
    let off = false;
    const t = window.setTimeout(() => {
      void fetchMakes(query).then((list) => !off && list && setFound({ q: query, list }));
    }, 250);
    return () => {
      off = true;
      window.clearTimeout(t);
    };
  }, [query, base?.ready]);
  const makes = query ? (found?.list ?? (base?.makes ?? []).filter((m) => searchMatches(m.name, query))) : (base?.makes ?? []);
  return (
    <Page title={title} onBack={onBack}>
      <SearchBox value={q} onChange={setQ} placeholder="Piemēram, audi a4" autoFocus />
      {!query && recents.models.length ? (
        <>
          <Gh>Nesen lietotie</Gh>
          <Grp>
            {recents.models.slice(0, 4).map((m) => (
              <Row key={m} tt={m} onClick={() => onPick({ text: m })} />
            ))}
          </Grp>
        </>
      ) : null}
      {query ? (
        <Grp>
          {match?.choices.map((c) => (
            <Row key={`${c.makeId}:${c.modelId}`} tt={`${c.make} ${c.model}`} onClick={() => onPick({ text: `${c.make} ${c.model}`, makeId: c.makeId, modelId: c.modelId })} />
          ))}
          <Row tt={`Izmantot «${query}»`} sb="CSDD formā modeli pārbaudīs vēlreiz" onClick={() => onPick({ text: query })} act />
        </Grp>
      ) : null}
      {base?.ready && makes.length ? (
        <>
          <Gh>{query ? "Markas" : "Biežākās markas"}</Gh>
          <Grp>
            {makes.slice(0, 80).map((m) => (
              <Row key={m.id} tt={m.name} chv onClick={() => onBrand(m)} />
            ))}
          </Grp>
        </>
      ) : null}
      {!base?.ready && !query ? <Empty text="CSDD marku saraksts vēl nav nolasīts. Ieraksti marku un modeli meklēšanas laukā." /> : null}
    </Page>
  );
}

export function BrandView({ make, onPick, onBack }: { make: Opt; onPick: (m: ModelPick) => void; onBack: () => void }) {
  const [q, setQ] = useState("");
  const [data, setData] = useState<{ read: boolean; models: Opt[] } | null | "error">(null);
  useEffect(() => {
    let off = false;
    const t = window.setTimeout(() => {
      void fetchMakeModels(make.id, q.trim()).then((d) => !off && setData(d ?? "error"));
    }, q ? 200 : 0);
    return () => {
      off = true;
      window.clearTimeout(t);
    };
  }, [make.id, q]);
  return (
    <Page title={make.name} onBack={onBack}>
      <SearchBox value={q} onChange={setQ} placeholder="Modelis" />
      {data === null ? <p className={s.pdfNote}>Ielādē...</p> : null}
      {data === "error" ? <Empty text="Neizdevās ielādēt modeļus. Pārbaudi savienojumu." /> : null}
      {data && data !== "error" && !data.read ? <Empty text="Šīs markas modeļi vēl nav nolasīti." /> : null}
      {data && data !== "error" && data.models.length ? (
        <Grp>
          {data.models.map((m) => (
            <Row key={m.id} tt={m.name} onClick={() => onPick({ text: `${make.name} ${m.name}`, makeId: make.id, modelId: m.id })} />
          ))}
        </Grp>
      ) : null}
      {data && data !== "error" && data.read && !data.models.length ? <Empty /> : null}
    </Page>
  );
}

/* ---- adrese ---- */
export function AddrView({ base, current, onPick, onBack }: { base: CatalogBase | null; current: IosAddress | null; onPick: (a: IosAddress) => void; onBack: () => void }) {
  const [path, setPath] = useState<AddrNode[]>([]);
  const [q, setQ] = useState("");
  const [nodes, setNodes] = useState<AddrNode[] | null | "error">(null);
  const [house, setHouse] = useState<AddrNode | null>(null);
  const [recents] = useState(() => (typeof window === "undefined" ? { models: [], addresses: [] } : readRecents()));
  const [free, setFree] = useState(current && !current.kavId ? current.text : "");
  const ready = base?.ready === true;
  const parent = path[path.length - 1];
  const query = q.trim();

  useEffect(() => {
    if (!ready) return;
    let off = false;
    setNodes(null);
    const t = window.setTimeout(() => {
      void fetchAddresses(query ? { q: query } : { parentId: parent?.kavId ?? "" }).then((n) => !off && setNodes(n ?? "error"));
    }, query ? 250 : 0);
    return () => {
      off = true;
      window.clearTimeout(t);
    };
  }, [ready, query, parent?.kavId]);

  if (house) return <HouseView node={house} onBack={() => setHouse(null)} onDone={onPick} />;

  if (!ready) {
    return (
      <Page title="Sākuma adrese" onBack={onBack}>
        <Grp>
          <label className={`${s.row} ${s.fr}`}>
            <span>Adrese</span>
            <input className={s.fld} value={free} onChange={(e) => setFree(e.target.value)} placeholder="Iela, mājas nr., pilsēta" maxLength={160} autoComplete="off" />
          </label>
        </Grp>
        <Btn disabled={!free.trim()} onClick={() => onPick({ text: free.trim(), kavId: "", houseName: "", houseNo: "" })}>
          Gatavs
        </Btn>
        <p className={s.fn} style={{ marginTop: 12 }}>CSDD adrešu saraksts vēl nav nolasīts.</p>
      </Page>
    );
  }

  const choose = (n: AddrNode) => (n.hasChildren ? (setPath((p) => [...p, n]), setQ("")) : n.sel ? setHouse(n) : undefined);
  return (
    <Page title={parent ? parent.text : "Sākuma adrese"} onBack={() => (path.length ? setPath((p) => p.slice(0, -1)) : onBack())}>
      <SearchBox value={q} onChange={setQ} placeholder="Pilsēta, pagasts vai iela" autoFocus />
      {!path.length && !query && recents.addresses.length ? (
        <>
          <Gh>Nesen lietotās</Gh>
          <Grp>
            {recents.addresses.slice(0, 4).map((a) => (
              <Row key={a.text} tt={a.text} ck={current?.text === a.text} onClick={() => onPick(a)} />
            ))}
          </Grp>
          <Gh>Cita adrese</Gh>
        </>
      ) : null}
      {parent?.sel && !query ? (
        <Grp>
          <Row tt={`Izvēlēties «${parent.text}»`} act chv onClick={() => setHouse(parent)} />
        </Grp>
      ) : null}
      {nodes === null ? <p className={s.pdfNote}>Ielādē...</p> : null}
      {nodes === "error" ? <Empty text="Neizdevās ielādēt adreses. Pārbaudi savienojumu." /> : null}
      {nodes && nodes !== "error" && nodes.length ? (
        <Grp>
          {nodes.map((n) => (
            <Row key={n.kavId} tt={n.street ? `${n.text}, ${n.street}${n.houseNo ? ` ${n.houseNo}` : ""}` : n.text} chv={n.hasChildren || n.sel} disabled={!n.hasChildren && !n.sel} onClick={() => choose(n)} />
          ))}
        </Grp>
      ) : null}
      {nodes && nodes !== "error" && !nodes.length ? <Empty /> : null}
    </Page>
  );
}

function HouseView({ node, onBack, onDone }: { node: AddrNode; onBack: () => void; onDone: (a: IosAddress) => void }) {
  const [no, setNo] = useState(node.houseNo ?? "");
  const [name, setName] = useState("");
  const [street, setStreet] = useState(node.street ?? "");
  const byHand = node.typeStreet === true;
  const parish = /pagasts$/i.test(node.text);
  const ok = Boolean(no.trim() || name.trim()) && (!byHand || parish || Boolean(street.trim()));
  const done = () => {
    const a: IosAddress = {
      text: [node.text, street.trim(), [name.trim(), no.trim()].filter(Boolean).join(" ")].filter(Boolean).join(", "),
      kavId: node.kavId,
      ...(byHand && street.trim() ? { street: street.trim() } : {}),
      houseName: name.trim(),
      houseNo: no.trim(),
    };
    pushRecent("addresses", a);
    onDone(a);
  };
  return (
    <Page title={node.text} onBack={onBack}>
      <Grp>
        {byHand ? (
          <label className={`${s.row} ${s.fr}`}>
            <span>Iela</span>
            <input className={s.fld} value={street} onChange={(e) => setStreet(e.target.value.slice(0, 80))} placeholder={parish ? "Nav obligāti" : "Ostas iela"} autoComplete="off" autoFocus />
          </label>
        ) : null}
        <label className={`${s.row} ${s.fr}`}>
          <span>Mājas numurs</span>
          <input className={s.fld} value={no} onChange={(e) => setNo(e.target.value.slice(0, 20))} inputMode="numeric" autoComplete="off" autoFocus={!byHand} />
        </label>
        <label className={`${s.row} ${s.fr}`}>
          <span>Mājas nosaukums</span>
          <input className={s.fld} value={name} onChange={(e) => setName(e.target.value.slice(0, 60))} autoComplete="off" />
        </label>
      </Grp>
      <Btn disabled={!ok} onClick={done}>
        Gatavs
      </Btn>
    </Page>
  );
}

/* ---- pārstāvis un CSDD nodaļa ---- */
export function RepsView({
  names,
  catalogReps,
  rep,
  repId,
  tradeAct,
  onPick,
  onBack,
}: {
  names: string[];
  catalogReps: Opt[];
  rep: string;
  repId: string;
  tradeAct: boolean;
  onPick: (name: string, id: string) => void;
  onBack: () => void;
}) {
  const [other, setOther] = useState(false);
  const [text, setText] = useState("");
  const useCatalog = !tradeAct && catalogReps.length > 0;
  return (
    <Page title="Pārstāvis" onBack={onBack}>
      <Grp>
        {useCatalog ? (
          <>
            <Row tt="Numura firmas pārstāvis" ck={!repId} onClick={() => onPick("", "")} />
            {catalogReps.map((r) => (
              <Row key={r.id} tt={r.name} ck={repId === r.id} onClick={() => onPick(r.name, r.id)} />
            ))}
          </>
        ) : (
          <>
            {names.map((n) => (
              <Row key={n} tt={n} ck={rep === n} onClick={() => onPick(n, "")} />
            ))}
            <Row tt="Cits" chv onClick={() => setOther(true)} />
          </>
        )}
      </Grp>
      {other ? (
        <>
          <Grp>
            <label className={`${s.row} ${s.fr}`}>
              <span>Vārds, uzvārds</span>
              <input className={s.fld} value={text} onChange={(e) => setText(e.target.value.slice(0, 80))} autoComplete="off" autoFocus />
            </label>
          </Grp>
          <Btn disabled={!text.trim()} onClick={() => onPick(text.trim(), "")}>
            Gatavs
          </Btn>
        </>
      ) : null}
    </Page>
  );
}

export function OfficesView({ offices, officeId, onPick, onBack }: { offices: Opt[]; officeId: string | null; onPick: (o: Opt | null) => void; onBack: () => void }) {
  return (
    <Page title="CSDD nodaļa" onBack={onBack}>
      <Grp>
        {offices.map((o) => (
          <Row key={o.id} tt={o.name} ck={officeId === o.id} onClick={() => onPick(o)} />
        ))}
        <Row tt="Neiekļaut" ck={officeId === ""} onClick={() => onPick(null)} />
      </Grp>
      {!offices.length ? <Empty text="CSDD nodaļu saraksts vēl nav nolasīts." /> : null}
    </Page>
  );
}

/** Modeļa jautājums (serveris atgrieza 2-3 līdzīgus): izvēle un pavadzīmi izraksta uzreiz. */
export function ChooseModelView({
  candidates,
  make,
  onPick,
  onBrowse,
  onBack,
  busy,
}: {
  candidates: ModelChoice[];
  make: Opt | null;
  onPick: (c: ModelChoice) => void;
  onBrowse: () => void;
  onBack: () => void;
  busy?: boolean;
}) {
  return (
    <>
      <Nav title="Izvēlies modeli" left="Atcelt" onLeft={onBack} />
      <div className={`${s.scroll} ${s.scrollPad}`}>
        <div className={s.msg}>
          <h2>Kurš modelis ir īstais?</h2>
          <p>
            {candidates.length
              ? `CSDD sarakstā ir ${candidates.length} līdzīgi modeļi. Kad izvēlēsies, pavadzīmi izrakstīs uzreiz.`
              : make
                ? `Izvēlies ${make.name} modeli no CSDD saraksta.`
                : "Izvēlies marku un modeli no CSDD saraksta."}
          </p>
        </div>
        {candidates.length ? (
          <Grp>
            {candidates.map((c) => (
              <Row key={`${c.makeId}:${c.modelId}`} tt={`${c.make} ${c.model}`} chv disabled={busy} onClick={() => onPick(c)} />
            ))}
          </Grp>
        ) : null}
        <Grp>
          <Row tt={make ? `Visi ${make.name} modeļi` : "Meklēt marku un modeli"} act chv onClick={onBrowse} />
        </Grp>
      </div>
    </>
  );
}
