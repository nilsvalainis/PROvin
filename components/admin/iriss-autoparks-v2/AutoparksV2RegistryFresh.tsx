"use client";

import { useState } from "react";
import { Grp, Row, Sheet } from "@/components/admin/ios/ui";
import { lvDaysAccusative, type RegistryFreshness } from "@/lib/iriss-autoparks-registry-freshness";

/** CSDD reģistra svaigums (makets 17.11): punkts + teksts. Zaļš / dzeltens / sarkans / pelēks (nav datu). */
export function RegistryFreshText({ fresh, prefix = "" }: { fresh: RegistryFreshness; prefix?: string }) {
  return (
    <span className={`ap2-fresh ${fresh.tone}`} title="Kad pēdējo reizi nolasīts CSDD tirdzniecības reģistrs">
      <i aria-hidden />
      <span>
        {prefix}
        {fresh.label}
      </span>
    </span>
  );
}

/** Brīdinājuma rinda saraksta augšā, ja reģistrs nav nolasīts ilgāk par nedēļu. Paliek, kamēr dati nav atjaunoti. */
export function RegistryStaleBanner({ fresh }: { fresh: RegistryFreshness }) {
  const [help, setHelp] = useState(false);
  if (fresh.tone !== "bad" || fresh.ageDays == null) return null;
  // "09.11." jau beidzas ar punktu - otru neliek.
  const last = `Pēdējo reizi ${fresh.lastLabel.endsWith(".") ? fresh.lastLabel : `${fresh.lastLabel}.`}`;
  return (
    <div role="alert">
      <Grp>
        <Row dot="err" tt={`CSDD reģistra dati nav atjaunoti ${lvDaysAccusative(fresh.ageDays)}`} sb={`${last} Akta nr. un statusi var būt veci.`} chv onClick={() => setHelp(true)} data="csdd-vecs" />
      </Grp>
      <Sheet open={help} title="CSDD reģistrs" onClose={() => setHelp(false)}>
        <RegistryStaleHelp last={last} />
      </Sheet>
    </div>
  );
}

export function RegistryStaleHelp({ last }: { last: string }) {
  return (
    <Grp>
      <Row tt={last} sb="Akta nr. un statusi var būt veci, jaunie pieņemtie auto var neparādīties. Pirms pavadzīmes vai pārdošanas pārbaudi e-CSDD." />
      <Row tt="Ziņo Andrim" sb="Nakts nolasījums no CSDD (Hetzner) nav atsūtījis datus." />
      <Row tt="Rezerves ceļš" sb="Aivars ieliek reģistra failu Dropbox mapē CSDD_registrs_IRISS, un Autoparks to paņem nākamajā rītā." />
    </Grp>
  );
}
