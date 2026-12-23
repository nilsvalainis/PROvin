/**
 * Kopīgais auto zīmējums no augšas visām shēmām (bojājumu kartīte, izsoļu vēsture, lakas karte): viena bilde, viens rāmis.
 * Rāmis 180x270, priekšpuse augšā. Fonu nezīmē - siluets stāv uz kartītes toņa.
 */
import { currentVehicleTopDataUri } from "@/lib/van-top-svg";

export const VEHICLE_TOP_W = 180;
export const VEHICLE_TOP_H = 270;

export function vehicleTopImageSvg(href: string = currentVehicleTopDataUri()): string {
  return `<image data-vehicle-top="" href="${href}" xlink:href="${href}" x="0" y="0" width="${VEHICLE_TOP_W}" height="${VEHICLE_TOP_H}" preserveAspectRatio="xMidYMid meet"/>`;
}

/** Smalkais palīgrežģis zem bojājumu iekrāsojuma. */
export function vehicleTopGridSvg(): string {
  return `<g fill="none" stroke="#94A3B8" stroke-width="0.5" stroke-dasharray="2.4 2.2" opacity="0.38">
    <line x1="90" y1="10" x2="90" y2="260"/>
    <line x1="20" y1="72" x2="160" y2="72"/>
    <line x1="20" y1="150" x2="160" y2="150"/>
    <line x1="20" y1="220" x2="160" y2="220"/>
  </g>`;
}
