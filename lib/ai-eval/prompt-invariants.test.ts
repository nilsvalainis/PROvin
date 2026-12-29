import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PROVIN_AI_PROMPT_VERSION } from "@/lib/ai-prompt-version";
import { PROVIN_BANNED_VOCABULARY } from "@/lib/provin-banned-vocabulary";
import {
  AI_DAMAGE_CLAIM_CONTEXT_RULES,
  AI_EV_BEV_FORENSICS_RULES,
  AI_EXPERT_PARAGRAPH_PRESENTATION,
  AI_HISTORICAL_REPORTS_CONTEXT_RULES,
  AI_MILEAGE_BAND_RISK_RULES,
  AI_NO_ESTIMATED_REPAIR_EUR_RULES,
  AI_OPERATOR_NOTES_EXECUTION_RULES,
  AI_PLAIN_LANGUAGE_TERMS,
  AI_POWERTRAIN_IDENTIFICATION_RULES,
  AI_SOURCES_COMPARISON_OVERVIEW_RULES,
  AI_RESOLVED_HISTORICAL_FINDINGS_RULES,
  AI_TA_COVERED_WEAR_RULES,
  AI_TECHNICAL_RISKS_FEW_SHOTS,
  AI_TECHNICAL_RISKS_FLAGSHIP_RULES,
  AI_TECHNICAL_RISKS_RESEARCH_RULES,
  AI_UNKNOWN_IS_NOT_A_RISK_RULES,
  AI_WRAP_FILM_RULES,
  AI_WINTER_SALT_RUST_RULES,
  AI_SOUTHERN_EUROPE_VISUAL_CAUTION_RULES,
  AI_PAINT_GAUGE_INSPECTION_RULES,
  AI_SUNROOF_DRAINAGE_INSPECTION_RULES,
  AI_TEST_DRIVE_GEARBOX_DMF_RULES,
  AI_SOURCE_FIELDS_FACTS_ONLY_RULES,
  AI_CROSS_FIELD_PORTFOLIO_RULES,
  AI_DEALER_COMMENT_CONSTRUCTION_RULES,
  AI_OIL_CHANGE_INTERVAL_RULES,
  AI_SERVICE_RECORD_LITERAL_RULES,
  AI_DOCUMENTED_SERVICE_WORK_RULES,
  AI_THIS_CAR_ONLY_LOGIC_RULES,
  HYBRID_COMMENT_RULES,
  PROVIN_COMMENT_BREVITY_RULES,
  PROVIN_FINISHED_REPORT_FEW_SHOT_EXAMPLES,
  PROVIN_REPORT_COPY_VOCABULARY,
  PROVIN_RESTRAINED_TONE_RULES,
  stripUnauthorizedEuroAmounts,
} from "@/lib/source-summary-comment-format";

const root = process.cwd();

function readRepo(rel: string): string {
  return readFileSync(join(root, rel), "utf8");
}

describe("PROVIN AI prompt invariants", () => {
  it("has a non-empty prompt version tag", () => {
    expect(PROVIN_AI_PROMPT_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}\.\d+$/);
    expect(readRepo("docs/style-examples-draft.md")).toMatch(/STATUSS: MELNRAKSTS/);
    expect(readRepo("lib/admin-ai-prompts.ts")).not.toMatch(/style-examples-draft/);
    expect(readRepo("lib/source-summary-comment-format.ts")).not.toMatch(/style-examples-draft/);
  });

  it("vocabulary forbids automobīlis", () => {
    expect(PROVIN_REPORT_COPY_VOCABULARY).toMatch(/NEVER "automobīlis"/i);
    expect(PROVIN_REPORT_COPY_VOCABULARY).toMatch(/HUMAN DASHES|ASCII hyphen/i);
    expect(PROVIN_REPORT_COPY_VOCABULARY).toMatch(/em dash/i);
  });

  it("damage claim rules require contextual EUR interpretation", () => {
    expect(AI_DAMAGE_CLAIM_CONTEXT_RULES).toMatch(/age at incident/i);
    expect(AI_DAMAGE_CLAIM_CONTEXT_RULES).toMatch(/premium/i);
    expect(AI_DAMAGE_CLAIM_CONTEXT_RULES).toMatch(/NEVER treat an insurance payout/i);
    expect(AI_CROSS_FIELD_PORTFOLIO_RULES).toMatch(/DEALER ↔ INCIDENTS|Dīlera remonta un negadījumu sasaiste/);
    expect(readRepo("lib/admin-ai-order-context.ts")).toMatch(/buildDealerIncidentLinkBrief/);
    expect(readRepo("lib/admin-ai-prompts.ts")).toMatch(/READ THE INCIDENT TABLES/);
    expect(readRepo("lib/admin-ai-prompts.ts")).toMatch(/READ OFICIĀLĀ DĪLERA DATI/);
  });

  it("hybrid rules keep anti-repetition + claim context", () => {
    expect(HYBRID_COMMENT_RULES).toContain("ANTI-REPETITION");
    expect(HYBRID_COMMENT_RULES).toContain("NOBRAUKUMA VĒSTURES KOMENTĀRS");
    expect(HYBRID_COMMENT_RULES).toContain("DAMAGE & CLAIM AMOUNT CONTEXT");
  });

  it("few-shots include claim-context and mileage-only synthesis examples", () => {
    expect(PROVIN_FINISHED_REPORT_FEW_SHOT_EXAMPLES).toMatch(/Zaudējumu apjoms kontekstā/i);
    expect(PROVIN_FINISHED_REPORT_FEW_SHOT_EXAMPLES).toMatch(
      /NOBRAUKUMA VĒSTURES KOMENTĀRS - vienīgā vieta/i,
    );
  });

  it("field-agent prompts encode field division and claim context", () => {
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toContain("FIELD DIVISION & ANTI-REPETITION");
    expect(prompts).toContain("COMPLEMENTARY SOURCES");
    expect(prompts).toContain("STRICT ROLES");
    expect(prompts).toContain("AI_DAMAGE_CLAIM_CONTEXT_RULES");
    expect(prompts).toContain("AI_EV_BEV_FORENSICS_RULES");
    expect(prompts).toContain("AI_AGGREGATE_KNOWLEDGE_RULES");
    expect(prompts).toContain("PROVIN_AI_PROMPT_VERSION");
    expect(prompts).toMatch(/NOBRAUKUMA VĒSTURES KOMENTĀRS/);
    expect(prompts).toContain("AI_CLIENT_PDF_EXPERT_MARKDOWN_RULES");
    expect(prompts).toContain("AI_FINNIK_TAXI_RULES");
    expect(prompts).toMatch(/Finnik „TAXI: Ja” skaidrojums[\s\S]*TIKAI Finnik/);
    expect(prompts).toMatch(/APPROVED BY IRISS/);
    // 25.12: foto analīzes prompts ir tikai kopā ar bildēm.
    expect(prompts).not.toContain("AI_LISTING_PHOTO_ANALYSIS_SYSTEM");
    expect(readRepo("lib/listing-photo-vision.ts")).toMatch(/Apraksti tikai to, kas konkrētā bildē ir redzams/);
    expect(prompts).toContain("AI_LISTING_IS_NOT_COUNTRY_CHANGE_RULES");
    expect(readRepo("lib/source-summary-comment-format.ts")).toMatch(
      /SLUDINĀJUMA VALSTS NAV FIZISKA PĀRVIETOŠANĀS/,
    );
  });

  it("inspection and seller prompts use heading-then-paragraph, not hyphen checklists", () => {
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(
      /AI_INSPECTION_RECOMMENDATIONS_SYSTEM[\s\S]*?NEKAD nesāc rindu ar "- "/,
    );
    expect(prompts).toMatch(
      /AI_SELLER_ANALYSIS_SYSTEM[\s\S]*?Virsraksts savā rindā/,
    );
    expect(prompts).toMatch(/NEKAD nesāc rindu ar "- "/);
  });

  it("listing peek email forbids markdown bold leftover from field-agent hooks", () => {
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(
      /AI_LISTING_PEEK_COMMENT_SYSTEM[\s\S]*?AI_CLIENT_EMAIL_FORMAT_RULES/,
    );
    expect(prompts).toMatch(
      /AI_LISTING_PEEK_COMMENT_SYSTEM[\s\S]*?Field-agent .*bold.*NEDER/,
    );
    expect(prompts).toMatch(
      /AI_LISTING_PEEK_COMMENT_SYSTEM[\s\S]*?VIENA rindkopa/,
    );
    expect(prompts).toMatch(
      /AI_LISTING_PEEK_COMMENT_SYSTEM[\s\S]*?NESĀC ar „Sveiki”|NESĀC ar „Labdien”/,
    );
  });

  it("summary prompt demands discussed facts, not dual-history or section recap", () => {
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(/AI_SUMMARY_ANALYSIS_SYSTEM[\s\S]*?apspriestos faktus/i);
    expect(prompts).toMatch(/AI_SUMMARY_ANALYSIS_SYSTEM[\s\S]*?NEKĀDĀ GADĪJUMĀ nepārraksti/i);
    expect(prompts).toMatch(/AI_SUMMARY_ANALYSIS_SYSTEM[\s\S]*?pārbaudi servisā/);
    expect(prompts).toMatch(/AI_SUMMARY_ANALYSIS_SYSTEM[\s\S]*?NERAKSTI sludinājuma cenu/);
    expect(prompts).toMatch(/AI_SUMMARY_ANALYSIS_SYSTEM[\s\S]*?ĪPAŠNIEKU SKAITS/);
    expect(prompts).toMatch(/AI_SUMMARY_ANALYSIS_SYSTEM[\s\S]*?nesummē/i);
    expect(prompts).toMatch(/AI_SUMMARY_ANALYSIS_SYSTEM[\s\S]*?dual-history/);
    expect(prompts).not.toMatch(/AI_SUMMARY_ANALYSIS_SYSTEM[\s\S]*?Kopējā aina/);
    expect(readRepo("lib/admin-ai-summary.ts")).toMatch(/stripSummaryDualismOpener/);
    expect(readRepo("lib/admin-ai-summary.ts")).toMatch(/pārbaudi servisā/);
  });

  it("field-agent prompts encode client value density and institutional memory", () => {
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(/CLIENT VALUE DENSITY/);
    expect(prompts).toMatch(/institutional memory/i);
    expect(prompts).toMatch(/VISIEM avotu|VISUS avotu/i);
  });

  it("ASV source comments stay in PROVIN branding without VIN Audit or Carfax", () => {
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(/ASV FOCUS/);
    expect(prompts).toMatch(/ASV FOCUS[\s\S]*?NEKAD neraksti VIN Audit, Carfax/);
    expect(prompts).toMatch(/ASV FOCUS[\s\S]*?Lite pret Full/);
  });

  it("field-agent prompts enforce digital-only limits and the shared tone canon", () => {
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(/AI_STYLE_CANON_SHARED/);
    expect(prompts).toMatch(/NOT.*physically inspected|fiziski nav apskatījis/i);
    expect(readRepo("lib/provin-style-canon.ts")).toMatch(/tehniski perfekts/);
    expect(readRepo("lib/provin-style-canon.ts")).toMatch(/AI_TONE_PRINCIPLE_RULES/);
    expect(readRepo("lib/provin-style-canon.ts")).toMatch(/Nepārspīlē un nemīkstini/);
    expect(readRepo("lib/provin-style-canon.ts")).toMatch(/AI_HUMAN_DASH_RULES/);
    expect(readRepo("lib/provin-style-canon.ts")).toMatch(/only the short ASCII hyphen/);
    expect(readRepo("lib/provin-style-canon.ts")).toMatch(/Jūdzes \(mi, miles, mph\) PROVIN tekstā nelieto/);
  });

  it("summary and inspection prompts require aggregate-specific technical risk analysis", () => {
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(/TEHNISKO RISKU ANALĪZE|TECHNICAL RISK ANALYSIS/i);
    expect(prompts).toMatch(/OPERATORA KOMANDAS/i);
    expect(prompts).toMatch(/klātienes pārbaudes|Agregātu riski|Tehnisko risku/i);
    expect(prompts).toMatch(/NESĀC ar „Sveiki”|NESĀC ar \"Sveiki\"|Bez „Sveiki”/i);
  });

  it("powertrain identification rules demand hypotheses, not invented engine codes", () => {
    expect(AI_POWERTRAIN_IDENTIFICATION_RULES).toMatch(/AGREGĀTU IDENTIFIKĀCIJA/);
    expect(AI_POWERTRAIN_IDENTIFICATION_RULES).toMatch(/1–2 visticamākos/);
    expect(AI_POWERTRAIN_IDENTIFICATION_RULES).toMatch(/kā to apstiprināt/);
    expect(AI_POWERTRAIN_IDENTIFICATION_RULES).toMatch(/Neizdomā kodu/);
    expect(AI_POWERTRAIN_IDENTIFICATION_RULES).toMatch(/vispārīgā, modeļa līmenī/);
    expect(AI_POWERTRAIN_IDENTIFICATION_RULES).toMatch(/VISI ražotāji|DARBA SECĪBA/);
    expect(AI_POWERTRAIN_IDENTIFICATION_RULES).toMatch(/dzinēja kodu/);
  });

  it("mileage-band rules calibrate risk without exaggeration", () => {
    expect(AI_MILEAGE_BAND_RISK_RULES).toMatch(/Nepārspīlē/);
    // 29.12 (Nils: riski nedrīkst būt maigi): skaita griestu «galvenais risks max 1-2» vairs nav.
    expect(AI_MILEAGE_BAND_RISK_RULES).not.toMatch(/maksimāli 1[–-]2|tikai 1[–-]2/);
    expect(AI_MILEAGE_BAND_RISK_RULES).toMatch(/risku skaitu neierobežo/);
    expect(AI_MILEAGE_BAND_RISK_RULES).toMatch(/20 000–40 000 km/);
    expect(AI_MILEAGE_BAND_RISK_RULES).toMatch(/nepierādītu/);
    expect(AI_MILEAGE_BAND_RISK_RULES).toMatch(/Vecums nav tas pats/);
  });

  it("both base system prompts train aggregate identification and mileage calibration", () => {
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toContain("AI_POWERTRAIN_IDENTIFICATION_RULES");
    expect(prompts).toContain("AI_MILEAGE_BAND_RISK_RULES");
    expect(prompts).toMatch(
      /PROVIN_FIELD_AGENT_SYSTEM[\s\S]*?\$\{AI_POWERTRAIN_IDENTIFICATION_RULES\}/,
    );
    expect(prompts).toMatch(
      /PROVIN_EXPERT_SYSTEM_PROMPT[\s\S]*?\$\{AI_MILEAGE_BAND_RISK_RULES\}/,
    );
  });

  it("technical risks flagship rules demand detail and only-applicable units", () => {
    expect(AI_TECHNICAL_RISKS_FLAGSHIP_RULES).toMatch(/4-7 sadaļas/);
    expect(AI_TECHNICAL_RISKS_FLAGSHIP_RULES).toMatch(/Active Steering/);
    expect(AI_TECHNICAL_RISKS_FLAGSHIP_RULES).toMatch(/M57/);
    expect(AI_TECHNICAL_RISKS_FLAGSHIP_RULES).toMatch(/Kas-NAV-dargs/);
    expect(AI_TECHNICAL_RISKS_FLAGSHIP_RULES).toMatch(/near-term-investment/);
    expect(AI_TECHNICAL_RISKS_FLAGSHIP_RULES).toMatch(/OM651\.913/);
    expect(AI_TECHNICAL_RISKS_FLAGSHIP_RULES).toMatch(/TIKAI AKTUĀLAIS/);
    expect(AI_TECHNICAL_RISKS_FLAGSHIP_RULES).toMatch(/uz-so-motoru-neattiecas/);
    expect(AI_TECHNICAL_RISKS_FLAGSHIP_RULES).toMatch(/I have analyzed/);
    expect(AI_TECHNICAL_RISKS_RESEARCH_RULES).toMatch(/Internal Analysis/);
  });

  it("technical risks research rules require European forum search when packs are thin", () => {
    expect(AI_TECHNICAL_RISKS_RESEARCH_RULES).toMatch(/WEB RESEARCH/);
    expect(AI_TECHNICAL_RISKS_RESEARCH_RULES).toMatch(/ENGINE CODE FIRST/);
    expect(AI_TECHNICAL_RISKS_RESEARCH_RULES).toMatch(/Motor-Talk/);
    expect(AI_TECHNICAL_RISKS_RESEARCH_RULES).toMatch(/Neizdomā/);
    expect(AI_TECHNICAL_RISKS_FEW_SHOTS).toMatch(/Paraugs A/);
    expect(AI_TECHNICAL_RISKS_FEW_SHOTS).toMatch(/Paraugs D/);
    expect(AI_TECHNICAL_RISKS_FEW_SHOTS).toMatch(/4-7 sadaļas/);
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    const block = prompts.slice(
      prompts.indexOf("AI_TECHNICAL_RISKS_ANALYSIS_SYSTEM"),
      prompts.indexOf("AI_INSPECTION_RECOMMENDATIONS_SYSTEM"),
    );
    expect(block).toMatch(/AI_TECHNICAL_RISKS_RESEARCH_RULES/);
    expect(block).toMatch(/AI_TECHNICAL_RISKS_FEW_SHOTS/);
    const tech = readRepo("lib/admin-ai-technical-risks.ts");
    expect(tech).toMatch(/maxSearches:\s*6/);
    expect(tech).toMatch(/16_000/);
  });

  it("technical risk analysis starts with risk facts, not a car-identity intro", () => {
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    const block = prompts.slice(
      prompts.indexOf("AI_TECHNICAL_RISKS_ANALYSIS_SYSTEM"),
      prompts.indexOf("AI_INSPECTION_RECOMMENDATIONS_SYSTEM"),
    );
    expect(block).toMatch(/Īsāka analīze nav kļūda/);
    expect(block).toMatch(/AI_TECHNICAL_RISKS_FLAGSHIP_RULES/);
    expect(block).toMatch(/NAV risks/);
    expect(AI_TECHNICAL_RISKS_FLAGSHIP_RULES).toMatch(/iekšēja/);
    expect(AI_TECHNICAL_RISKS_FLAGSHIP_RULES).toMatch(/Pirmā rindkopa/);
    expect(AI_TECHNICAL_RISKS_FLAGSHIP_RULES).not.toMatch(/maksimāli 1[–-]2/);
    expect(AI_TECHNICAL_RISKS_FLAGSHIP_RULES).toMatch(/bez skaita griestiem/);
    expect(AI_TECHNICAL_RISKS_FLAGSHIP_RULES).toMatch(/NOSACĪTA/);
    expect(AI_TECHNICAL_RISKS_FLAGSHIP_RULES).toMatch(/aprīkojums \+ šī mezgla risks/i);
    expect(AI_TECHNICAL_RISKS_FLAGSHIP_RULES).toMatch(/veiksmīgākā konstrukcija/);
    const tech = readRepo("lib/admin-ai-technical-risks.ts");
    expect(tech).toMatch(/formatApplicableUnitFactsForPrompt/);
    expect(tech).toMatch(/unitFactsPromptBlock/);
    expect(readRepo("lib/admin-ai-technical-risk-map.ts")).toMatch(/unitFactsBrief/);
    expect(tech).toMatch(/slavinošu prezentāciju/);
    expect(tech).toMatch(/nelieto „obligāti”/);
    expect(tech).toMatch(/buildAggregateIdentificationBrief/);
    expect(tech).toMatch(/Pirmā sadaļa/);
    expect(tech).toMatch(/Nepārspīlē/);
    expect(tech).toMatch(/20–40 tūkst\. km/);
    expect(tech).toMatch(/varbūtības × ietekmes/);
    expect(tech).toMatch(/Īsāka analīze nav kļūda/);
  });

  it("inspection recommendations convert remaining uncertainty into buyer actions", () => {
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    const block = prompts.slice(
      prompts.indexOf("AI_INSPECTION_RECOMMENDATIONS_SYSTEM"),
      prompts.indexOf("AI_SELLER_ANALYSIS_SYSTEM"),
    );
    expect(block).toMatch(/NE pa vienai rindkopai katram risku blokam/);
    expect(block).toMatch(/350–800 šim laukam NEATTIECAS/);
    const insp = readRepo("lib/admin-ai-inspection.ts");
    expect(insp).toMatch(/NE pa vienai rindkopai katram risku blokam/);
  });

  it("operator notes are prepended with highest priority", () => {
    const notes = readRepo("lib/admin-ai-operator-notes.ts");
    expect(notes).toMatch(/SAISTOŠS DARBA UZDEVUMS/);
    expect(notes).toMatch(/NEDRĪKSTI izmest faktus|NEDRĪKSTI APGRAIZĪT/);
    expect(notes).toMatch(/AI_OPERATOR_NOTES_EXECUTION_RULES/);
    expect(notes).toMatch(/aiMaxLenForOperatorNotes/);
    expect(notes).toMatch(/parts\.push\(userPrompt/);
  });

  it("operator notes execution forbids cherry-picking and padding", () => {
    expect(AI_OPERATOR_NOTES_EXECUTION_RULES).toMatch(/BINDING WORK ORDER/);
    expect(AI_OPERATOR_NOTES_EXECUTION_RULES).toMatch(/never cherry-pick/);
    expect(AI_OPERATOR_NOTES_EXECUTION_RULES).toMatch(/tikai par/);
    expect(AI_OPERATOR_NOTES_EXECUTION_RULES).toMatch(/No extra paragraphs/);
    expect(HYBRID_COMMENT_RULES).toMatch(/BINDING WORK ORDER/);
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(
      /PROVIN_FIELD_AGENT_SYSTEM[\s\S]*?\$\{AI_OPERATOR_NOTES_EXECUTION_RULES\}/,
    );
    expect(prompts).toMatch(
      /PROVIN_EXPERT_CORE_SYSTEM[\s\S]*?\$\{AI_OPERATOR_NOTES_EXECUTION_RULES\}/,
    );
    expect(PROVIN_COMMENT_BREVITY_RULES).toMatch(/OPERATOR NOTES OVERRIDE/);
  });

  it("TA covered wear, unknown-is-not-risk, and workshop terms apply to every field agent", () => {
    expect(AI_TA_COVERED_WEAR_RULES).toMatch(/CSDD TA COVERED WEAR/);
    expect(AI_TA_COVERED_WEAR_RULES).toMatch(/SVAIGA/);
    expect(AI_TA_COVERED_WEAR_RULES).toMatch(/MK 295/);
    expect(AI_UNKNOWN_IS_NOT_A_RISK_RULES).toMatch(/UNKNOWN IS NOT A RISK/);
    expect(AI_UNKNOWN_IS_NOT_A_RISK_RULES).toMatch(/15\+/);
    expect(AI_PLAIN_LANGUAGE_TERMS).toMatch(/divmasu spararats/);
    expect(AI_PLAIN_LANGUAGE_TERMS).toMatch(/ieplūdes kolektors/);
    expect(AI_HISTORICAL_REPORTS_CONTEXT_RULES).toMatch(/ADAPT \/ SUPPLEMENT \/ CONNECT/);
    expect(AI_HISTORICAL_REPORTS_CONTEXT_RULES).toMatch(/STYLE MEMORY|instance facts|NEVER take instance/i);
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(
      /PROVIN_FIELD_AGENT_SYSTEM[\s\S]*?\$\{AI_TA_COVERED_WEAR_RULES\}/,
    );
    expect(prompts).toMatch(
      /PROVIN_FIELD_AGENT_SYSTEM[\s\S]*?\$\{AI_UNKNOWN_IS_NOT_A_RISK_RULES\}/,
    );
    expect(prompts).toMatch(
      /PROVIN_FIELD_AGENT_SYSTEM[\s\S]*?\$\{AI_PLAIN_LANGUAGE_TERMS\}/,
    );
    expect(readRepo("lib/admin-ai-order-context.ts")).toMatch(/buildTechnicalInspectionCoverageBrief/);
    expect(readRepo("lib/admin-ai-order-context.ts")).toMatch(/buildStyleCorpusAiContext/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/code\.startsWith\("canonical_"\)/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).not.toMatch(
      /i\.code\.startsWith\("vocabulary_"\)/,
    );
    expect(readRepo("lib/admin-ai-historical-context.ts")).toMatch(/listNewestOrderDraftSessionIds/);
  });

  it("dealer comments and oil field split roles and never repeat PDF tables (Nils 22.11)", () => {
    // „Komentāri”: bez identifikācijas, vizīšu saraksta un eļļas tēmas; tikai secinājumi.
    expect(AI_DEALER_COMMENT_CONSTRUCTION_RULES).toMatch(/TABLES ALREADY IN THE PDF/);
    expect(AI_DEALER_COMMENT_CONSTRUCTION_RULES).toMatch(/no identification paragraph/);
    expect(AI_DEALER_COMMENT_CONSTRUCTION_RULES).toMatch(/no visit-by-visit list/);
    expect(AI_DEALER_COMMENT_CONSTRUCTION_RULES).toMatch(/Lielie mezgli un remonti/);
    expect(AI_DEALER_COMMENT_CONSTRUCTION_RULES).toMatch(/Atsaukumi, kampaņas un garantijas darbi/);
    // Nils 22.11 (2): dīlera komentāros tikai fakti - nekādas „Ko pārbaudīt apskatē” lomas.
    expect(AI_DEALER_COMMENT_CONSTRUCTION_RULES).not.toMatch(/4\) Ko pārbaudīt apskatē/);
    expect(AI_DEALER_COMMENT_CONSTRUCTION_RULES).toMatch(/NO RECOMMENDATIONS/);
    expect(AI_DEALER_COMMENT_CONSTRUCTION_RULES).toMatch(/POSITION IS NOT AN ACTION/);
    expect(AI_DEALER_COMMENT_CONSTRUCTION_RULES).not.toMatch(/Agregātu \/ aprīkojuma identifikācija/);
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(/does NOT write about engine oil changes or service intervals at all/);
    expect(prompts).toMatch(/DO NOT re-list the individual intervals or dates from that table/);
    expect(prompts).toMatch(/no „Lielo mezglu apkopes” paragraph/);
    const src = readRepo("lib/admin-ai-source-comment.ts");
    expect(src).toMatch(/DEALER_COMMENTS_NO_TABLE_REPEAT_DIRECTIVE/);
    expect(src).toMatch(/Tabulas rindas NEPĀRRAKSTI/);
    expect(src).toMatch(/Lielos mezglus, kārbas eļļu, remontus, kampaņas un citus darbus šeit NERAKSTI/);
    // Opus pārbaude + deterministisks tīkls izmet atkārtojumus.
    expect(readRepo("lib/dealer-comments-review.ts")).toMatch(/extraSystemRules: DEALER_REVIEW_DEDUP_RULES/);
    expect(readRepo("lib/dealer-data-job.ts")).toMatch(/dropDealerCommentsDuplicatingOil\(/);
  });

  it("dealer comments require a heading per role with a blank line", () => {
    expect(AI_DEALER_COMMENT_CONSTRUCTION_RULES).toMatch(/HARD LINE BREAKS/);
    expect(AI_DEALER_COMMENT_CONSTRUCTION_RULES).toMatch(/blank line/);
    expect(AI_DEALER_COMMENT_CONSTRUCTION_RULES).toMatch(/<strong>Virsraksts<\/strong>/);
    expect(readRepo("lib/admin-ai-prompts.ts")).toMatch(/\$\{AI_DEALER_COMMENT_CONSTRUCTION_RULES\}/);
    expect(readRepo("lib/dealer-data-job.ts")).toMatch(/aiExpertSourceCommentToRichHtml/);
    expect(readRepo("lib/ai-comment-breadth.ts")).toMatch(
      /nākamo virsrakstu nekad nelīmē/,
    );
    expect(readRepo("lib/admin-ai-source-comment.ts")).toMatch(
      /sourceCommentLengthLineForBreadth/,
    );
    expect(readRepo("lib/admin-ai-source-comment.ts")).toMatch(/shouldIsolateDealerComments/);
    expect(readRepo("lib/admin-ai-source-comment.ts")).toMatch(/DEALER_ISOLATED_COMMENT_DIRECTIVE/);
    expect(readRepo("lib/dealer-data-job.ts")).toMatch(/isolateDealerComments: true/);
    expect(readRepo("lib/dealer-data-job.ts")).toMatch(/oe_vin_lookup/);
    // Nils 20.11: ja vēsturē ir ieraksti - OE VIN Lookup, ja tas datus nedod - VIN Decoder.
    expect(readRepo("lib/dealer-data-job.ts")).toMatch(/planDealerVinDecodeStep/);
    expect(readRepo("lib/dealer-data-job.ts")).toMatch(/VIN Decoder/);
    expect(readRepo("lib/dealer-data-job.ts")).toMatch(/oe_service_history/);
    expect(readRepo("lib/dealer-data-job.ts")).toMatch(/outputLang: commentLang/);
    expect(readRepo("lib/admin-ai-source-comment.ts")).toMatch(/dealerCommentLanguageDirective/);
  });

  it("oil-change interval math lives only in the dealer field", () => {
    expect(AI_OIL_CHANGE_INTERVAL_RULES).toMatch(/Eļļas maiņas intervāli/);
    expect(AI_OIL_CHANGE_INTERVAL_RULES).toMatch(/manufacturer interval|ražotāja/i);
    expect(AI_OIL_CHANGE_INTERVAL_RULES).toMatch(/10 000 km/);
    expect(HYBRID_COMMENT_RULES).toMatch(/Eļļas maiņas intervāli/);
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(
      /PROVIN_FIELD_AGENT_SYSTEM[\s\S]*?\$\{AI_OIL_CHANGE_INTERVAL_RULES\}/,
    );
    expect(prompts).toMatch(/aiAutoRecordsOilIntervalSystemPrompt/);
    expect(prompts).toMatch(/ACTIVE FIELD: OFICIĀLĀ DĪLERA DATI — Eļļas maiņas intervāli/);
    expect(AI_OIL_CHANGE_INTERVAL_RULES).toMatch(/Ražotāja intervāls/);
    expect(AI_OIL_CHANGE_INTERVAL_RULES).toMatch(/not a claim the oil was skipped/);
    expect(AI_OIL_CHANGE_INTERVAL_RULES).toMatch(/never a guessed 24 months|1 year|1 gads/);
    expect(readRepo("lib/admin-ai-source-comment.ts")).toMatch(/oilChangeIntervalNotes/);
    expect(readRepo("lib/admin-ai-source-comment.ts")).toMatch(/Dzinēja kods/);
  });

  it("winter salt rust is mandatory in risks and inspection when the exposure brief says so", () => {
    expect(AI_WINTER_SALT_RUST_RULES).toMatch(/WINTER SALT RUST/);
    // 01.12 (A11): valstis tikai no brīfa rindas «Ekspluatācija fiksēta:», bez piemēru saraksta (no tā radās «Somija»).
    expect(AI_WINTER_SALT_RUST_RULES).toMatch(/Ekspluatācija fiksēta/);
    expect(AI_WINTER_SALT_RUST_RULES).not.toMatch(/Zviedrija, Somija/);
    expect(AI_WINTER_SALT_RUST_RULES).toMatch(/Generic „Vācija” alone is NOT this trigger/);
    expect(AI_WINTER_SALT_RUST_RULES).toMatch(/raised-probability|varbūtība/);
    expect(AI_WINTER_SALT_RUST_RULES).toMatch(/riteņu arkas/);
    expect(AI_WINTER_SALT_RUST_RULES).toMatch(/sliekš/);
    expect(AI_WINTER_SALT_RUST_RULES).toMatch(/numura zīmes/);
    expect(AI_WINTER_SALT_RUST_RULES).toMatch(/plastmasa|stiklašķiedra/);
    expect(AI_WINTER_SALT_RUST_RULES).toMatch(/Bagāžnieka vāks: tērauds|ONLY when the brief says/);
    expect(AI_UNKNOWN_IS_NOT_A_RISK_RULES).toMatch(/WINTER SALT RUST/);
    expect(AI_TA_COVERED_WEAR_RULES).toMatch(/WINTER SALT RUST|Climate rust/);
    expect(AI_RESOLVED_HISTORICAL_FINDINGS_RULES).toMatch(/WINTER SALT RUST/);
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(
      /PROVIN_FIELD_AGENT_SYSTEM[\s\S]*?\$\{AI_WINTER_SALT_RUST_RULES\}/,
    );
    expect(prompts).toMatch(/AI_TECHNICAL_RISKS_ANALYSIS_SYSTEM[\s\S]*?ZIEMAS SĀLS/);
    expect(prompts).toMatch(/AI_INSPECTION_RECOMMENDATIONS_SYSTEM[\s\S]*?Ziemas sāls/);
    expect(readRepo("lib/admin-ai-order-context.ts")).toMatch(/buildWinterSaltRustBrief/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/winter_salt_rust_missing/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/winter_salt_plastic_tailgate/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/winterSaltRustRequiredInPrompt/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/winterSaltTailgateMaterialFromPrompt/);
    expect(readRepo("lib/admin-ai-winter-salt-rust.ts")).toMatch(/inferTailgateRustMaterial/);
    expect(readRepo("lib/admin-ai-winter-salt-rust.ts")).toMatch(/buildSouthernEuropeVisualCautionBrief/);
    expect(AI_SOUTHERN_EUROPE_VISUAL_CAUTION_RULES).toMatch(/ITALY \/ FRANCE/);
    expect(AI_SOUTHERN_EUROPE_VISUAL_CAUTION_RULES).toMatch(/repainted panels|pārkrāsoti/);
    expect(readRepo("lib/admin-ai-order-context.ts")).toMatch(/buildSouthernEuropeVisualCautionBrief/);
    expect(readRepo("lib/admin-ai-inspection.ts")).toMatch(/VIZUĀLA PIESARDZĪBA/);
  });

  it("mileage forensics briefs and case overview feed FLASH MAX comments", () => {
    expect(AI_SOURCES_COMPARISON_OVERVIEW_RULES).toMatch(/CASE OVERVIEW/);
    expect(AI_SOURCES_COMPARISON_OVERVIEW_RULES).toMatch(/NAV neatkarīgi|NOT independent/i);
    expect(AI_SOURCES_COMPARISON_OVERVIEW_RULES).toMatch(/nezinām/);
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(
      /PROVIN_FIELD_AGENT_SYSTEM[\s\S]*?\$\{AI_SOURCES_COMPARISON_OVERVIEW_RULES\}/,
    );
    expect(prompts).toMatch(/AI_SOURCES_COMPARISON_SYSTEM[\s\S]*?ZINĀMS/);
    expect(prompts).toMatch(/AI_SOURCES_COMPARISON_SYSTEM[\s\S]*?NAV ZINĀMS/);
    expect(readRepo("lib/admin-ai-order-context.ts")).toMatch(/buildMileageForensicsBrief/);
    expect(readRepo("lib/admin-ai-order-context.ts")).toMatch(/buildCommentLengthBudgetBrief/);
    expect(readRepo("lib/admin-flash-max.ts")).toMatch(/id: "sources_comparison"/);
    expect(readRepo("lib/admin-flash-max.ts")).toMatch(/flashMaxJobModelTier[\s\S]*?return "gemini-flash"/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/CHEAP_CORRECTION_RETRY_CODES/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/CHEAP_LENGTH_SKIP_FIELDS/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/too_long/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/commentLengthLimitsWaived/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/"source"/);
    expect(readRepo("lib/ai-comment-length-budget.ts")).toMatch(/COMMENT_LENGTH_BUDGET/);
    expect(readRepo("lib/ai-comment-length-budget.ts")).toMatch(/commentLengthLimitsWaived/);
    expect(readRepo("lib/ai-comment-length-budget.ts")).toMatch(/buildCommentBreadthBrief/);
    expect(readRepo("lib/ai-comment-breadth.ts")).toMatch(/Komentāra platums \(FLASH MAX\)/);
    expect(readRepo("lib/admin-flash-max.ts")).toMatch(/defaultFlashMaxBreadths/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/parseCommentBreadthFromPrompt/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/planning_leak/);
    expect(readRepo("lib/source-summary-comment-format.ts")).toMatch(/stripLeakedAiPlanningPreamble/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/i\.code\.startsWith\("internal_"\)/);
    expect(readRepo("lib/source-summary-comment-format.ts")).toMatch(/stripInternalClientLeaks/);
    expect(readRepo("lib/admin-ai-tirgus-market.ts")).toMatch(/finalizeProvinExpertAiComment/);
    expect(readRepo("lib/admin-ai-listing-peek.ts")).toMatch(/finalizeProvinExpertAiComment/);
  });

  it("paint-gauge inspection is mandatory for every car in ieteikumi", () => {
    expect(AI_PAINT_GAUGE_INSPECTION_RULES).toMatch(/PAINT THICKNESS/);
    expect(AI_PAINT_GAUGE_INSPECTION_RULES).toMatch(/STATIC BLOCK/);
    expect(AI_PAINT_GAUGE_INSPECTION_RULES).toMatch(/100 līdz 150/);
    expect(AI_PAINT_GAUGE_INSPECTION_RULES).toMatch(/50 līdz 150/);
    expect(AI_PAINT_GAUGE_INSPECTION_RULES).toMatch(/iekšējās ailes/i);
    expect(AI_PAINT_GAUGE_INSPECTION_RULES).toMatch(/krāsas biezuma mērītāj/);
    expect(AI_PAINT_GAUGE_INSPECTION_RULES).toMatch(/Virsbūve jāpārbauda/);
    expect(AI_PAINT_GAUGE_INSPECTION_RULES).not.toMatch(/Virsbūve obligāti/);
    expect(AI_PAINT_GAUGE_INSPECTION_RULES).toMatch(/PAINT THICKNESS/);
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(
      /PROVIN_FIELD_AGENT_SYSTEM[\s\S]*?\$\{AI_PAINT_GAUGE_INSPECTION_RULES\}/,
    );
    expect(prompts).toMatch(/PROVIN_EXPERT_SYSTEM_PROMPT[\s\S]*?\$\{AI_PAINT_GAUGE_INSPECTION_RULES\}/);
    expect(HYBRID_COMMENT_RULES).not.toMatch(/PAINT THICKNESS/);
    expect(prompts).toMatch(/AI_INSPECTION_RECOMMENDATIONS_SYSTEM[\s\S]*?Virsbūves stāvoklis un krāsas biezums/);
    expect(prompts).toMatch(/AI_INSPECTION_RECOMMENDATIONS_SYSTEM[\s\S]*?tipiski 6-12/);
    expect(readRepo("lib/admin-ai-inspection.ts")).toMatch(/Virsbūves stāvoklis un krāsas biezums/);
    expect(readRepo("lib/admin-ai-inspection.ts")).toMatch(/tipiski 6-12/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/paint_gauge_missing/);
    expect(AI_SOURCE_FIELDS_FACTS_ONLY_RULES).toMatch(/FACTS ONLY/);
    expect(AI_SOURCE_FIELDS_FACTS_ONLY_RULES).toMatch(/Datu specifika/);
    expect(AI_SOURCE_FIELDS_FACTS_ONLY_RULES).toMatch(/neizslēdz/);
    expect(HYBRID_COMMENT_RULES).toMatch(/SOURCE FIELDS = FACTS ONLY|Do not interpret/);
    expect(readRepo("lib/admin-ai-source-comment.ts")).toMatch(
      /keepSourceCommentAfterExpansionStrip/,
    );
    expect(readRepo("lib/source-summary-comment-format.ts")).toMatch(
      /stripSourceFieldExpansions\(source\)\.trim\(\) \|\| source/,
    );
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/source_field_expansion/);
    expect(readRepo("lib/ai-comment-length-budget.ts")).toMatch(/inspection:[\s\S]*?14_000/);
  });

  it("sunroof drainage is mandatory in inspection when equipment or listing shows a sunroof", () => {
    expect(AI_SUNROOF_DRAINAGE_INSPECTION_RULES).toMatch(/SUNROOF \/ PANORAMIC ROOF DRAINAGE/);
    expect(AI_SUNROOF_DRAINAGE_INSPECTION_RULES).toMatch(/grīdas paklāji/);
    expect(AI_SUNROOF_DRAINAGE_INSPECTION_RULES).toMatch(/drenāžas/);
    expect(AI_SUNROOF_DRAINAGE_INSPECTION_RULES).toMatch(/Do NOT invent a sunroof/);
    expect(AI_SUNROOF_DRAINAGE_INSPECTION_RULES).toMatch(/Volkswagen/);
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(
      /PROVIN_FIELD_AGENT_SYSTEM[\s\S]*?\$\{AI_SUNROOF_DRAINAGE_INSPECTION_RULES\}/,
    );
    expect(prompts).toMatch(/AI_INSPECTION_RECOMMENDATIONS_SYSTEM[\s\S]*?Jumta lūka/);
    expect(readRepo("lib/admin-ai-inspection.ts")).toMatch(/jumta lūkas drenāž/);
    expect(readRepo("lib/admin-ai-aggregate-identification.ts")).toMatch(/sunroofInspectionFlagLine/);
    expect(readRepo("lib/sunroof-equipment.ts")).toMatch(/textIndicatesSunroof/);
  });

  it("test-drive prompts name S-Tronic takeoff, DMF listen, and V6 leak check before and after load", () => {
    expect(AI_TEST_DRIVE_GEARBOX_DMF_RULES).toMatch(/S-TRONIC|S-Tronic/);
    expect(AI_TEST_DRIVE_GEARBOX_DMF_RULES).toMatch(/sajūga disku/);
    expect(AI_TEST_DRIVE_GEARBOX_DMF_RULES).toMatch(/left front wheel|kreis/);
    expect(AI_TEST_DRIVE_GEARBOX_DMF_RULES).toMatch(/COLD|aukstam/i);
    expect(AI_TEST_DRIVE_GEARBOX_DMF_RULES).toMatch(/before and after|pirms.*pēc/i);
    expect(AI_TEST_DRIVE_GEARBOX_DMF_RULES).toMatch(/Tiptronic/);
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(
      /PROVIN_FIELD_AGENT_SYSTEM[\s\S]*?\$\{AI_TEST_DRIVE_GEARBOX_DMF_RULES\}/,
    );
    expect(prompts).toMatch(
      /PROVIN_EXPERT_SYSTEM_PROMPT[\s\S]*?\$\{AI_TEST_DRIVE_GEARBOX_DMF_RULES\}/,
    );
    expect(prompts).toMatch(/AI_INSPECTION_RECOMMENDATIONS_SYSTEM[\s\S]*?7 pakāpju S-Tronic/);
    expect(prompts).toMatch(/AI_INSPECTION_RECOMMENDATIONS_SYSTEM[\s\S]*?gan pirms, gan pēc/i);
    expect(readRepo("lib/admin-ai-inspection.ts")).toMatch(/bremžu atlaišanas/);
    expect(readRepo("lib/provin-aggregate-case-rules.ts")).toMatch(/gan pirms, gan pēc/);
    expect(readRepo("lib/provin-aggregate-case-rules.ts")).toMatch(/sajūga disku nodilumu/);
  });

  it("wrap / film rules force a mention in risks and summary when any field has a wrap", () => {
    expect(AI_WRAP_FILM_RULES).toMatch(/WRAP \/ FILM/);
    expect(AI_WRAP_FILM_RULES).toMatch(/aplīm/);
    expect(AI_WRAP_FILM_RULES).toMatch(/zem (?:the )?film|zem plēves|without removing/i);
    expect(AI_UNKNOWN_IS_NOT_A_RISK_RULES).toMatch(/WRAP \/ FILM/);
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(
      /PROVIN_FIELD_AGENT_SYSTEM[\s\S]*?\$\{AI_WRAP_FILM_RULES\}/,
    );
    expect(prompts).toMatch(/AI_TECHNICAL_RISKS_ANALYSIS_SYSTEM[\s\S]*?WRAP \/ APLĪMĒŠANA/);
    expect(prompts).toMatch(/AI_SUMMARY_ANALYSIS_SYSTEM[\s\S]*?WRAP \/ APLĪMĒŠANA/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/wrap_film_missing/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/mentionsVehicleWrapInOrderFacts/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/wrap_film_invented/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/foreign_audit_fact_copied/);
    expect(readRepo("lib/admin-ai-historical-context.ts")).toMatch(/sanitizeOtherAuditSnippet/);
    expect(readRepo("lib/admin-ai-historical-context.ts")).toMatch(/OTHER_AUDIT_STYLE_HEADING/);
    expect(readRepo("lib/admin-ai-summary.ts")).toMatch(/WRAP_FILM|aplīmēšana/);
    expect(readRepo("lib/admin-ai-technical-risks.ts")).toMatch(/WRAP_FILM|aplīmēšana/);
    expect(AI_WRAP_FILM_RULES).toMatch(/NOT a trigger|NAV fakts|do not mention wrap at all/i);
  });

  it("documented service, this-car-only logic and oil gaps are in the prompts", () => {
    expect(AI_OIL_CHANGE_INTERVAL_RULES).toMatch(/Independent \/ non-dealer|ārpus oficiālā dīlera|may have been done elsewhere/i);
    expect(AI_DOCUMENTED_SERVICE_WORK_RULES).toMatch(/DOCUMENTED SERVICE WORK/);
    expect(AI_DOCUMENTED_SERVICE_WORK_RULES).toMatch(/zobsiksna/);
    expect(AI_THIS_CAR_ONLY_LOGIC_RULES).toMatch(/THIS CAR ONLY/);
    expect(AI_THIS_CAR_ONLY_LOGIC_RULES).toMatch(/EVERY manufacturer|every make/i);
    expect(AI_DOCUMENTED_SERVICE_WORK_RULES).toMatch(/EVERY manufacturer/);
    expect(AI_OPERATOR_NOTES_EXECUTION_RULES).toMatch(/SOURCE TARGETING/);
    expect(AI_WINTER_SALT_RUST_RULES).toMatch(/Do not name Lietuva or Igaunija/);
    expect(AI_WINTER_SALT_RUST_RULES).toMatch(/Never list Latvija/);
    expect(readRepo("lib/admin-ai-prompts.ts")).toMatch(
      /PROVIN_FIELD_AGENT_SYSTEM[\s\S]*?\$\{AI_DOCUMENTED_SERVICE_WORK_RULES\}/,
    );
    expect(readRepo("lib/admin-ai-prompts.ts")).toMatch(
      /PROVIN_FIELD_AGENT_SYSTEM[\s\S]*?\$\{AI_THIS_CAR_ONLY_LOGIC_RULES\}/,
    );
    expect(readRepo("lib/admin-ai-prompts.ts")).toMatch(
      /PROVIN_FIELD_AGENT_SYSTEM[\s\S]*?\$\{AI_SERVICE_RECORD_LITERAL_RULES\}/,
    );
    expect(readRepo("lib/admin-ai-prompts.ts")).toMatch(
      /PROVIN_EXPERT_CORE_SYSTEM[\s\S]*?\$\{AI_SERVICE_RECORD_LITERAL_RULES\}/,
    );
  });

  it("service records stay literal; no 150-200 km outlook block (29.12)", () => {
    expect(AI_SERVICE_RECORD_LITERAL_RULES).toMatch(/SERVICE RECORD LITERAL READING/);
    expect(AI_SERVICE_RECORD_LITERAL_RULES).toMatch(/Transmisijas apkope/);
    expect(AI_SERVICE_RECORD_LITERAL_RULES).toMatch(/Akumulators/);
    expect(AI_SERVICE_RECORD_LITERAL_RULES).toMatch(/Li-ion/);
    expect(AI_SERVICE_RECORD_LITERAL_RULES).toMatch(/NO SOURCE URLS|http/);
    expect(AI_SERVICE_RECORD_LITERAL_RULES).toMatch(/persona noun|FORBIDDEN PERSONA/);
    expect(AI_SERVICE_RECORD_LITERAL_RULES).toMatch(/km nav|Nav ierakstu/);
    // 29.12 (likums 17.12 «bez km diapazoniem»): «150-200 tūkst. km outlook (mandatory)» izņemts.
    expect(AI_MILEAGE_BAND_RISK_RULES).not.toMatch(/150[–-]200 tūkst|outlook/);
    expect(readRepo("lib/provin-aggregate-case-rules.ts")).toMatch(/renault_h5h_tce/);
    expect(readRepo("lib/provin-aggregate-case-rules.ts")).toMatch(/RN17/);
  });

  it("resolved historical TA findings are not an in-person hunt list", () => {
    expect(AI_RESOLVED_HISTORICAL_FINDINGS_RULES).toMatch(/RESOLVED HISTORICAL FINDINGS/);
    expect(AI_RESOLVED_HISTORICAL_FINDINGS_RULES).toMatch(/cietās daļiņas/);
    expect(AI_RESOLVED_HISTORICAL_FINDINGS_RULES).toMatch(/rūsa/);
    expect(AI_RESOLVED_HISTORICAL_FINDINGS_RULES).toMatch(/2\+ year/);
    expect(PROVIN_FINISHED_REPORT_FEW_SHOT_EXAMPLES).toMatch(/datos jau novērstus defektus/);
    expect(PROVIN_FINISHED_REPORT_FEW_SHOT_EXAMPLES).not.toMatch(
      /viens mērījums ir situatīvs un jāpārbauda klātienē/,
    );
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(
      /PROVIN_FIELD_AGENT_SYSTEM[\s\S]*?\$\{AI_RESOLVED_HISTORICAL_FINDINGS_RULES\}/,
    );
    expect(prompts).toMatch(
      /PROVIN_EXPERT_CORE_SYSTEM[\s\S]*?\$\{AI_RESOLVED_HISTORICAL_FINDINGS_RULES\}/,
    );
    expect(prompts).toMatch(/CSDD FOCUS:[\s\S]*?cietās daļiņas/);
  });

  it("estimated repair EUR is banned from expert comments", () => {
    expect(AI_NO_ESTIMATED_REPAIR_EUR_RULES).toMatch(/NO ESTIMATED REPAIR EUR/);
    expect(AI_NO_ESTIMATED_REPAIR_EUR_RULES).toMatch(/orientējoši 400-800 €/);
    expect(AI_NO_ESTIMATED_REPAIR_EUR_RULES).toMatch(/ZERO estimated EUR/);
    expect(AI_TECHNICAL_RISKS_FLAGSHIP_RULES).toMatch(/Bez orientējošām EUR joslām/);
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toMatch(
      /PROVIN_FIELD_AGENT_SYSTEM[\s\S]*?\$\{AI_STYLE_CANON_SHARED\}/,
    );
    expect(prompts).toMatch(
      /PROVIN_EXPERT_CORE_SYSTEM[\s\S]*?\$\{AI_STYLE_CANON_SHARED\}/,
    );
    expect(readRepo("lib/provin-style-canon.ts")).toMatch(/AI_EUR_CANON_RULES/);
    expect(prompts).toMatch(/NERAKSTI aptuvenās remonta/);
    const tech = readRepo("lib/admin-ai-technical-risks.ts");
    expect(tech).toMatch(/NERAKSTI aptuvenās remonta izmaksas eiro/);
    expect(tech).not.toMatch(/aptuvenās remonta izmaksas EUR diapazonā/);
  });

  it("hybrid comment rules waive short length when operator supplies detail", () => {
    expect(HYBRID_COMMENT_RULES).toMatch(/LENGTH OVERRIDE/i);
    expect(HYBRID_COMMENT_RULES).toMatch(/IGNORE character\/paragraph ceilings/i);
    expect(HYBRID_COMMENT_RULES).toMatch(/heading-then-paragraph/i);
    expect(HYBRID_COMMENT_RULES).toMatch(/do not substantially shorten/i);
    expect(HYBRID_COMMENT_RULES).toMatch(/Esošais melnraksts/);
  });

  it("restrained tone rules ban hyperbole and absolute claims", () => {
    expect(PROVIN_RESTRAINED_TONE_RULES).toMatch(/RESTRAINED EXPERT VOICE/);
    expect(PROVIN_RESTRAINED_TONE_RULES).toMatch(/„kritisks”/);
    expect(PROVIN_RESTRAINED_TONE_RULES).toMatch(/„anomālija”/);
    expect(PROVIN_RESTRAINED_TONE_RULES).toMatch(/„neatbilstība”/);
    expect(PROVIN_RESTRAINED_TONE_RULES).toMatch(/No exclamation marks/i);
  });

  it("brevity rules keep fields short and move comparison to the summary", () => {
    expect(PROVIN_COMMENT_BREVITY_RULES).toMatch(/BREVITY & FOCUS/);
    expect(PROVIN_COMMENT_BREVITY_RULES).toMatch(/LENGTH CEILINGS/);
    expect(PROVIN_COMMENT_BREVITY_RULES).toMatch(/ONE short sentence/i);
    expect(PROVIN_COMMENT_BREVITY_RULES).not.toMatch(/FLAGSHIP EXCEPTION/);
    expect(PROVIN_COMMENT_BREVITY_RULES).toMatch(/flagship fields live only/i);
    expect(PROVIN_COMMENT_BREVITY_RULES).toMatch(/3\. Kopsavilkums/);
  });

  it("expert presentation and field-agent prompts carry restraint and brevity", () => {
    expect(AI_EXPERT_PARAGRAPH_PRESENTATION).toContain("RESTRAINED EXPERT VOICE");
    expect(AI_EXPERT_PARAGRAPH_PRESENTATION).toContain("BREVITY & FOCUS");
    expect(AI_EXPERT_PARAGRAPH_PRESENTATION).not.toMatch(/\*\*Anomālija:\*\*/);
    const prompts = readRepo("lib/admin-ai-prompts.ts");
    expect(prompts).toContain("AI_EXPERT_PARAGRAPH_PRESENTATION");
    expect(prompts).toContain("AI_STYLE_CANON_SHARED");
    expect(prompts).toMatch(/LENGTH CEILINGS/);
    expect(readRepo("lib/source-summary-comment-format.ts")).toContain("PROVIN_RESTRAINED_TONE_RULES");
    expect(readRepo("lib/source-summary-comment-format.ts")).toContain("PROVIN_COMMENT_BREVITY_RULES");
  });

  it("few-shot examples stay free of hyperbole", () => {
    expect(PROVIN_FINISHED_REPORT_FEW_SHOT_EXAMPLES).not.toMatch(
      /kritisk|anomālij|katastrofāl/i,
    );
  });

  it("summary generation synthesizes already-generated sections without web search", () => {
    const summary = readRepo("lib/admin-ai-summary.ts");
    expect(summary).toMatch(/adminGenerateExpertText/);
    expect(summary).toMatch(/Tehnisko risku|NEATKĀRTO|nedublē|NEDUBLĒ/i);
    const tech = readRepo("lib/admin-ai-technical-risks.ts");
    expect(tech).toMatch(/adminGenerateTextWithWebSearch/);
    const dispatch = readRepo("lib/admin-ai-dispatch.ts");
    expect(dispatch).toMatch(/aiGenerateTextWithWebSearch/);
    expect(dispatch).toMatch(/geminiGenerateTextWithGoogleSearch/);
  });

  it("avg annual mileage banner is removed from info banners", () => {
    const banners = readRepo("lib/provin-alert-banners.ts");
    expect(banners).not.toMatch(/avg_annual_mileage/);
    expect(banners).not.toMatch(/computeAverageAnnualMileage/);
    expect(banners).toMatch(/lv_registration_tenure/);
  });

  it("manual polish stays Sonnet; automatic final review uses Opus", () => {
    const polish = readRepo("lib/admin-ai-polish.ts");
    expect(polish).toMatch(/CLAUDE_MODEL_SONNET/);
    expect(polish).toMatch(/CLAUDE_MODEL_OPUS/);
    expect(polish).toMatch(/applyProvinReportCopyVocabulary/);
    expect(polish).not.toMatch(/CLAUDE_MODEL_HAIKU/);
    expect(polish).toMatch(/polishLatvianTextWithAi[\s\S]*CLAUDE_MODEL_SONNET/);
    expect(polish).toMatch(/finalizeGeneratedComment[\s\S]*CLAUDE_MODEL_OPUS/);
  });

  it("Haiku Latvian prose is post-edited by Sonnet grammar polish", () => {
    const ai = readRepo("lib/admin-ai.ts");
    expect(ai).toMatch(/polishHaikuLatvianProse/);
    expect(ai).toMatch(/AI_LV_POLISH_SYSTEM/);
    expect(ai).toMatch(/model:\s*CLAUDE_MODEL_SONNET/);
    expect(ai).toMatch(/opts\.skipLatvianPolish \? raw : polishHaikuLatvianProse/);
  });

  it("dispatch runs one automatic final Claude review after generation", () => {
    const dispatch = readRepo("lib/admin-ai-dispatch.ts");
    expect(dispatch).toMatch(/finalizeGeneratedComment/);
    expect(dispatch).toMatch(/skipLatvianPolish: true/);
    expect(readRepo("lib/admin-ai-prompts.ts")).toMatch(/AI_LV_FINAL_REVIEW_SYSTEM/);
    expect(readRepo("lib/admin-ai-polish.ts")).toMatch(/finalizeGeneratedComment/);
    expect(readRepo("lib/admin-copilot-ai.ts")).toMatch(/finalizeCopilotAiResponse/);
    expect(readRepo("lib/admin-ai-listing-peek.ts")).toMatch(/finalizeGeneratedComment/);
  });

  it("comment generation can dispatch to Gemini for light tiers", () => {
    const dispatch = readRepo("lib/admin-ai-dispatch.ts");
    expect(dispatch).toMatch(/geminiGenerateExpertText/);
    expect(dispatch).toMatch(/geminiGenerateTextWithGoogleSearch/);
    expect(dispatch).toMatch(/isGeminiAdminTier/);
    const ui = readRepo("components/admin/AdminAiGenerateWithPrefill.tsx");
    expect(ui).toMatch(/recommendedTier/);
    expect(ui).toMatch(/aiAdminButtonOrder/);
    expect(ui).toMatch(/openDialog\(tier\)/);
    expect(readRepo("lib/ai-admin-field-defaults.ts")).toMatch(
      /AI_ADMIN_TIER_BUTTON_ORDER[^=]*= \["gemini-flash", "pro"\]/,
    );
    expect(readRepo("lib/ai-admin-model-tier.ts")).toMatch(/return "Smart"/);
    expect(readRepo("lib/gemini-model-failover.ts")).toMatch(/gemini-3\.8-flash/);
    expect(readRepo("lib/ai-model-failover.ts")).toMatch(/claude-opus-5-5/);
    expect(readRepo("lib/admin-ai-prompts.ts")).toMatch(
      /aiSourceCommentSystemPrompt[\s\S]*\$\{PROVIN_EXPERT_CORE_SYSTEM\}/,
    );
  });

  it("Claude requests cache the stable system prompt", () => {
    const ai = readRepo("lib/admin-ai.ts");
    expect(ai).toMatch(/cache_control/);
    expect(ai).toMatch(/ephemeral/);
    expect(ai).toMatch(/cacheReadInputTokens/);
  });

  it("PDF extract and copilot default to Sonnet, not Opus", () => {
    expect(readRepo("lib/source-pdf-ai-extract.ts")).toMatch(/CLAUDE_MODEL_EXTRACT/);
    expect(readRepo("lib/source-pdf-ai-extract.ts")).not.toMatch(/CLAUDE_MODEL_OPUS/);
    expect(readRepo("lib/csdd-ai-structured.ts")).not.toMatch(/CLAUDE_MODEL_OPUS/);
    expect(readRepo("lib/admin-copilot-ai.ts")).not.toMatch(/CLAUDE_MODEL_OPUS/);
    expect(readRepo("lib/copilot-vendor-pdf-agent.ts")).not.toMatch(/CLAUDE_MODEL_OPUS/);
    expect(readRepo("lib/admin-vehicle-reports-ai.ts")).not.toMatch(/CLAUDE_MODEL_OPUS/);
  });

  it("E60 expensive-option traps are not injected onto BMW 3-series", () => {
    const ident = readRepo("lib/admin-ai-aggregate-identification.ts");
    expect(ident).toMatch(/isBmw3SeriesChassis/);
    expect(ident).toMatch(/E60\/E61 dārgo slazdu katalogu/);
    expect(ident).not.toMatch(/Šie dārgie vecuma slazdi sarakstā NAV minēti/);
    const packs = readRepo("lib/provin-aggregate-case-rules.ts");
    expect(packs).toMatch(/if \(series3\) return 0/);
    expect(packs).toMatch(/PX61\|PX51/);
    expect(packs).not.toMatch(/\|\| \/\^PX\/\.test\(fp\.typeCode/);
  });

  it("banned client-facing vocabulary (saime, Baltija, injektori, kancelejisms) is absent from prompt sources", () => {
    const filesToScan = [
      "lib/source-summary-comment-format.ts",
      "lib/admin-ai-prompts.ts",
      "lib/admin-ai-technical-risks.ts",
      "lib/admin-ai-aggregate-identification.ts",
      "lib/admin-ai-aggregate-knowledge.ts",
      "lib/provin-aggregate-case-rules.ts",
      "lib/land-rover-v6-diesel.ts",
      "lib/admin-ai-land-rover-v6-diesel.ts",
    ];
    for (const file of filesToScan) {
      const src = readRepo(file);
      for (const entry of PROVIN_BANNED_VOCABULARY) {
        expect(src, `${file} must not use "${entry.label}" (banned vocabulary)`).not.toMatch(
          entry.pattern,
        );
      }
    }
  });

  it("banned vocabulary single source of truth feeds both prompt and eval", () => {
    expect(readRepo("lib/source-summary-comment-format.ts")).toMatch(
      /buildBannedVocabularyPromptRules/,
    );
    expect(readRepo("lib/source-summary-comment-format.ts")).toMatch(
      /buildForbiddenPersonaNounPromptRules/,
    );
    expect(readRepo("lib/ai-eval/comment-quality.ts")).toMatch(/findBannedVocabularyHits/);
    expect(readRepo("lib/ai-eval/comment-quality.ts")).toMatch(/findForbiddenPersonaNounHits/);
    expect(readRepo("lib/source-summary-comment-format.ts")).toMatch(/stripForbiddenPersonaNouns/);
  });

  it("injected persona-noun ban reaches the vocabulary prompt without living in admin-ai-prompts.ts", () => {
    expect(PROVIN_REPORT_COPY_VOCABULARY).toContain("FORBIDDEN PERSONA NOUNS");
    expect(AI_EXPERT_PARAGRAPH_PRESENTATION).toContain("FORBIDDEN PERSONA NOUNS");
    expect(readRepo("lib/admin-ai-prompts.ts")).not.toMatch(/ekspert/i);
    expect(readRepo("lib/admin-ai-source-comment.ts")).not.toMatch(/ekspert/i);
    expect(readRepo("lib/admin-ai-sources-comparison.ts")).not.toMatch(/ekspert/i);
    expect(readRepo("lib/admin-ai-summary.ts")).not.toMatch(/ekspert/i);
    expect(readRepo("lib/admin-ai-tirgus-market.ts")).not.toMatch(/ekspert/i);
    expect(readRepo("lib/admin-ai-order-context.ts")).not.toMatch(/ekspert/i);
  });

  it("EUR safety net keeps 2.0 TDI / 0.03 headings instead of chopping the paragraph start", () => {
    const input = [
      "Eļļas sūkņa piedziņas ass",
      "2.0 TDI dzinējiem ar CAHA kodu ass nodilums ir tipisks.",
      "",
      "Cieto daļiņu rādītājs",
      "Dūmainības koeficients 0.03 ir labvēlīgs signāls datos.",
    ].join("\n");
    const out = stripUnauthorizedEuroAmounts(input);
    expect(out).toContain("Eļļas sūkņa piedziņas ass\n2.0 TDI");
    expect(out).toContain("Cieto daļiņu rādītājs\nDūmainības koeficients 0.03");
  });

  it("stripUnauthorizedEuroAmounts drops only the sentence carrying € / EUR", () => {
    const input =
      "Šis ir teikums bez naudas pieminēšanas. Nomaiņa izmaksā apmēram 250-500 € servisā. Trešais teikums turpinās normāli.";
    const out = stripUnauthorizedEuroAmounts(input);
    expect(out).not.toMatch(/€/);
    expect(out).toMatch(/Šis ir teikums bez naudas pieminēšanas/);
    expect(out).toMatch(/Trešais teikums turpinās normāli/);
  });

  it("technical risks and inspection generators apply the EUR safety-net filter", () => {
    expect(readRepo("lib/admin-ai-technical-risks.ts")).toMatch(/stripUnauthorizedEuroAmounts/);
    expect(readRepo("lib/admin-ai-inspection.ts")).toMatch(/stripUnauthorizedEuroAmounts/);
    expect(readRepo("lib/admin-ai-summary.ts")).toMatch(/stripUnauthorizedEuroAmounts/);
  });

  it("EV forensics rules cover SOH and charging habits", () => {
    expect(AI_EV_BEV_FORENSICS_RULES).toMatch(/SOH/i);
    expect(AI_EV_BEV_FORENSICS_RULES).toMatch(/20.?80/i);
    expect(AI_EV_BEV_FORENSICS_RULES).toMatch(/DC|ātrā/i);
  });

  it("prepare-draft parallelizes source comments", () => {
    const prep = readRepo("lib/admin-prepare-draft.ts");
    expect(prep).toMatch(/Promise\.all/);
    expect(prep).toMatch(/modelTier/);
    expect(prep.lastIndexOf("generateMileageCommentWithAi")).toBeLessThan(
      prep.lastIndexOf("AI_SOURCE_COMMENT_BLOCK_KEYS.map"),
    );
    expect(prep.lastIndexOf("generateIncidentsSummaryWithAi")).toBeLessThan(
      prep.lastIndexOf("AI_SOURCE_COMMENT_BLOCK_KEYS.map"),
    );
    expect(prep).toMatch(/isAutoSourcesComparisonEnabled/);
    expect(prep).toMatch(/PREPARE_DRAFT_SOURCES_COMPARISON_OFF_DETAIL/);
    expect(readRepo("lib/admin-sources-comparison-config.ts")).toMatch(/izslēgts/);
    expect(readRepo(".env.example")).toMatch(/PROVIN_AUTO_SOURCES_COMPARISON/);
  });

  it("comment generators prepend KANONISKIE FAKTI via compact context", () => {
    // 17.12: konteksts rēķina faktus vienreiz (buildCanonicalFacts) un liek SITUĀCIJAS KARTI pirms lapas.
    expect(readRepo("lib/admin-ai-order-context.ts")).toMatch(/buildCanonicalFacts\(input\)/);
    expect(readRepo("lib/admin-ai-order-context.ts")).toMatch(/\[situation, facts\.sheet\]/);
    expect(readRepo("lib/admin-ai-order-context.ts")).toMatch(/AiCommentPromptKind/);
    expect(readRepo("lib/canonical-facts-sheet.ts")).toMatch(/KANONISKIE FAKTI/);
    expect(readRepo("lib/canonical-facts-sheet.ts")).toMatch(/N īpašnieki = N-1 maiņas/);
    expect(readRepo("app/api/admin/ai/fact-check/route.ts")).toMatch(/checkCommentContradictions/);
    for (const rel of [
      "lib/admin-ai-source-comment.ts",
      "lib/admin-ai-mileage-comment.ts",
      "lib/admin-ai-incidents-summary.ts",
      "lib/admin-ai-summary.ts",
      "lib/admin-ai-technical-risks.ts",
    ]) {
      expect(readRepo(rel)).toMatch(/buildAiCommentGenerationContext/);
    }
  });

  it("Gemini 3 uses minimal thinking so comments are not billed empty", () => {
    const thinking = readRepo("lib/gemini-thinking-config.ts");
    // Zemākais atbalstītais līmenis pēc modeļa (3.8 / 4 / Pro: `low`, citi: `minimal`), nekad pēc `enabled`.
    expect(thinking).toMatch(/thinkingLevel: geminiLowestThinkingLevel\(model\)/);
    expect(thinking).toMatch(/\? "low" : "minimal"/);
    expect(thinking).not.toMatch(/thinkingLevel: enabled \? "low"/);
    expect(thinking).toMatch(/thinkingBudget: enabled \? GEMINI_25_THINKING_BUDGET_ENABLED : GEMINI_25_THINKING_BUDGET_DISABLED/);
    expect(thinking).toMatch(/return isGemini25Model\(model\)/);
    expect(readRepo("lib/admin-gemini.ts")).toMatch(/isGeminiThinkingUnsupported/);
    expect(readRepo("lib/admin-gemini.ts")).toMatch(/thoughtsTokenCount/);
    expect(readRepo("lib/admin-gemini.ts")).toMatch(/shouldGeminiModelFailover/);
    expect(readRepo("lib/gemini-model-failover.ts")).toMatch(/isAiEmptyGeneratedTextError/);
    expect(readRepo("lib/admin-ai-source-comment.ts")).toMatch(
      /keepSourceCommentAfterExpansionStrip/,
    );
  });

  /**
   * generateContent: Gemini 3 uses thinkingLevel; 2.5 uses thinkingBudget.
   * Both in one request = 400. Sampling params are omitted on every model.
   */
  it("sends one Gemini thinking field per family and omits sampling params", () => {
    const thinking = readRepo("lib/gemini-thinking-config.ts");
    for (const branch of thinking.split("return { thinkingConfig:").slice(1)) {
      const cfg = branch.slice(0, branch.indexOf("}"));
      expect(/thinkingLevel/.test(cfg) && /thinkingBudget/.test(cfg)).toBe(false);
    }
    expect(thinking).toMatch(/thinkingLevel: geminiLowestThinkingLevel\(model\)/);
    expect(thinking).toMatch(/thinkingBudget:/);
    const gemini = readRepo("lib/admin-gemini.ts");
    expect(gemini).not.toMatch(/\btemperature\s*:/);
    expect(gemini).not.toMatch(/\btopP\s*:/);
    expect(gemini).not.toMatch(/\btopK\s*:/);
    expect(gemini).toMatch(/geminiGenerationConfigPayload/);
  });

  /** Tukša atbilde (tokeni apmaksāti) jāatkārto ar apcirptu domāšanu, ne jāparāda kā tukšs lauks. */
  it("retries Gemini without thinking when the paid answer came back empty", () => {
    const gemini = readRepo("lib/admin-gemini.ts");
    expect(gemini).toMatch(/isAiEmptyGeneratedTextError/);
    expect(readRepo("lib/admin-ai-incomplete.ts")).toMatch(/ai_empty_content_max_tokens/);
  });

  it("admin AI routes attach usage to JSON responses", () => {
    expect(readRepo("app/api/admin/ai/source-comment/route.ts")).toMatch(/nextJsonWithAiUsage/);
    expect(readRepo("app/api/admin/ai/tirgus-market/route.ts")).toMatch(/nextJsonBodyWithAiUsage/);
    expect(readRepo("app/api/admin/ai/listing-peek-comment/route.ts")).toMatch(
      /nextJsonBodyWithAiUsage/,
    );
    expect(readRepo("app/api/admin/prepare-draft/route.ts")).toMatch(/nextJsonBodyWithAiUsage/);
    expect(readRepo("components/admin/OrderDetailWorkspace.tsx")).toMatch(/AdminAiSessionCostBar/);
  });

  it("comment generation awaits AI usage helper so empty/failed calls surface as errors", () => {
    expect(readRepo("app/api/admin/ai/source-comment/route.ts")).toMatch(
      /return await nextJsonWithAiUsage/,
    );
    expect(readRepo("app/api/admin/ai/mileage-comment/route.ts")).toMatch(
      /return await nextJsonWithAiUsage/,
    );
  });

  it("Claude text generation bounds thinking so comments are not billed empty", () => {
    const ai = readRepo("lib/admin-ai.ts");
    expect(ai).toMatch(/effort:\s*"low"/);
    expect(ai).toMatch(/opus-5-5/i);
    expect(ai).toMatch(/adaptive thinking/);
    expect(ai).toMatch(/MAX_TOKENS_TEXT = 32_000/);
    expect(ai).toMatch(/shouldAiModelFailover/);
    expect(ai).not.toMatch(/FAILOVER_BACKOFF_MS/);
    expect(readRepo("lib/admin-gemini.ts")).not.toMatch(/FAILOVER_BACKOFF_MS/);
    expect(readRepo("components/admin/OrderDetailWorkspace.tsx")).toMatch(
      /readGeneratedAdminAiText/,
    );
  });

  it("text generation streams so a paid-but-cut-off answer is still salvaged", () => {
    const ai = readRepo("lib/admin-ai.ts");
    expect(ai).toMatch(/messages\.stream\(/);
    expect(ai).toMatch(/partial_text_salvaged/);
    expect(ai).toMatch(/TEXT_REQUEST_TIMEOUT_MS = 280_000/);
    expect(ai).toMatch(/WEB_SEARCH_REQUEST_TIMEOUT_MS = 280_000/);
    expect(ai).toMatch(/AiIncompleteCommentError/);
    expect(ai).not.toMatch(/return salvaged;/);
    const gemini = readRepo("lib/admin-gemini.ts");
    expect(gemini).toMatch(/generateContentStream/);
    expect(gemini).toMatch(/partial_text_salvaged/);
    expect(gemini).toMatch(/maxOutputTokens/);
    expect(gemini).toMatch(/geminiGenerationConfigPayload/);
    expect(gemini).toMatch(/streamGenerateContent/);
    expect(gemini).toMatch(/AiIncompleteCommentError/);
    expect(readRepo("lib/admin-ai-route-response.ts")).toMatch(/ai_empty_content/);
    expect(readRepo("lib/admin-ai-route-response.ts")).toMatch(/ai_incomplete_comment/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/SELF_CORRECTION_RETRY_CODES/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).not.toMatch(
      /SELF_CORRECTION_RETRY_CODES = new Set\(\[[\s\S]*markdown_asterisk/,
    );
    expect(readRepo("lib/admin-ai.ts")).toMatch(/aiBudgetAllowsRetry/);
    expect(readRepo("lib/admin-gemini.ts")).toMatch(/aiBudgetAllowsRetry/);
  });

  it("comment generation waits for JSON instead of a live preview stream", () => {
    expect(readRepo("lib/admin-ai-stream-client.ts")).toMatch(/Accept:\s*"application\/json"/);
    expect(readRepo("components/admin/OrderDetailWorkspace.tsx")).toMatch(/generateAdminAiText/);
    expect(readRepo("components/admin/OrderDetailWorkspace.tsx")).toMatch(
      /generateAdminAiText\(\s*"\/api\/admin\/ai\/source-comment"/,
    );
    expect(readRepo("components/admin/OrderDetailWorkspace.tsx")).not.toMatch(/AdminAiStreamPreview/);
    expect(readRepo("components/admin/AdminListingAnalysisSourceBlock.tsx")).toMatch(
      /generateAdminAiText/,
    );
    expect(readRepo("components/admin/AdminListingAnalysisSourceBlock.tsx")).not.toMatch(
      /AdminAiStreamPreview/,
    );
  });

  it("AI field errors are rendered visibly, not as 9px amber whispers", () => {
    for (const file of [
      "components/admin/OrderDetailWorkspace.tsx",
      "components/admin/AdminListingAnalysisSourceBlock.tsx",
      "components/admin/AdminSourceCommentField.tsx",
      "components/admin/AdminTirgusSourceBlock.tsx",
      "components/admin/AdminListingPeekCommentComposer.tsx",
    ]) {
      const src = readRepo(file);
      expect(src).toMatch(/AdminAiFieldError/);
      expect(src).not.toMatch(/text-\[9px\] leading-snug text-amber-800\/90/);
    }
    expect(readRepo("components/admin/AdminAiFieldError.tsx")).toMatch(/role="alert"/);
  });

  it("training panel v2 and length rules v2 stay behind flags", () => {
    expect(readRepo("lib/feature-flags-v2.ts")).toMatch(/TRAINING_V2/);
    expect(readRepo("lib/feature-flags-v2.ts")).toMatch(/LENGTH_RULES_V2/);
    expect(readRepo("lib/admin-ai-aggregate-knowledge.ts")).toMatch(/isTrainingV2Enabled/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/appendLengthRulesV2ToSystem/);
    expect(readRepo("lib/ai-length-rules-v2.ts")).toMatch(/g1_tr_length_regen/);
    expect(readRepo("lib/ai-length-rules-v2.ts")).toMatch(/g2_summary_length_regen/);
    expect(readRepo("lib/ai-length-rules-v2.ts")).toMatch(/g3_km_range_heading/);
    expect(readRepo("lib/ai-length-rules-v2.ts")).toMatch(/g4_imperative_wording/);
    expect(readRepo("lib/admin-ai-dispatch.ts")).toMatch(/consultative_wording/);
    expect(readRepo("lib/provin-aggregate-case-rules.ts")).toMatch(/klaņu šāl/);
    expect(readRepo("lib/admin-audit-knowledge-owner-seed.ts")).toMatch(/ki_owner_n57_conrod_bearings/);
    expect(readRepo("lib/ai-length-rules-v2.ts")).toMatch(/Šajā nobraukuma posmā/);
    expect(readRepo("lib/ai-length-rules-v2.ts")).toMatch(/secinājuma teikums pirmais/);
    expect(readRepo("lib/admin-audit-learning-extract.ts")).toMatch(/isTrainingV2Enabled/);
    expect(readRepo("lib/admin-ai-draft-fields.ts")).toMatch(/workspace.aiDrafts/);
    expect(readRepo("components/admin/AdminAuditKnowledgePanelV2.tsx")).toMatch(/Nolasīt vecās atskaites/);
    expect(readRepo("components/admin/AdminAuditKnowledgePanelV2.tsx")).toMatch(/Gaida apstiprinājumu/);
    expect(readRepo("components/admin/AdminAuditKnowledgePanelV2.tsx")).toMatch(/Ko AI zina/);
    expect(readRepo("components/admin/AdminAuditKnowledgePanelV2.tsx")).toMatch(/Nepareizi apgalvojumi/);
    expect(readRepo("components/admin/AdminOrderAiKnowledgeUsed.tsx")).toMatch(/Ko AI izmantoja šajā atskaitē/);
  });

  it("comment AI routes use the 300s Fluid Compute ceiling", () => {
    for (const route of [
      "app/api/admin/ai/summary-analysis/route.ts",
      "app/api/admin/ai/technical-risk-analysis/route.ts",
      "app/api/admin/ai/seller-analysis/route.ts",
      "app/api/admin/ai/source-comment/route.ts",
      "app/api/admin/ai/inspection-recommendations/route.ts",
    ]) {
      expect(readRepo(route)).toMatch(/maxDuration = 300/);
    }
    expect(readRepo("lib/ai-request-budget.ts")).toMatch(/AI_ROUTE_MAX_DURATION_SEC = 300/);
    expect(readRepo("lib/admin-ai.ts")).toMatch(/TEXT_REQUEST_TIMEOUT_MS = 280_000/);
    expect(readRepo("lib/admin-gemini.ts")).toMatch(/TEXT_REQUEST_TIMEOUT_MS = 280_000/);
  });
});
