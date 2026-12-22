import type { B2bDemoOrder } from "@/lib/b2b-demo-types";

/** Ko forma sūta serverim (POST/PATCH). Tas pats objekts salīdzina, vai ir nesaglabātas izmaiņas. */
export function b2bDemoOrderPayload(order: B2bDemoOrder) {
  return {
    clientFirstName: order.clientFirstName,
    clientLastName: order.clientLastName,
    clientName: `${order.clientFirstName} ${order.clientLastName}`.trim() || order.clientName,
    phone: order.phone,
    email: order.email,
    orderDate: order.orderDate,
    brandModel: order.brandModel,
    vin: order.vin,
    productionYears: order.productionYears,
    totalBudget: order.totalBudget,
    engineType: order.engineType,
    transmission: order.transmission,
    bodyType: order.bodyType,
    driveType: order.driveType,
    seatCount: order.seatCount,
    maxMileage: order.maxMileage,
    preferredColors: order.preferredColors,
    nonPreferredColors: order.nonPreferredColors,
    interiorFinish: order.interiorFinish,
    dealLeasingOrCredit: order.dealLeasingOrCredit,
    dealClientFinancing100: order.dealClientFinancing100,
    dealClientFinancing20: order.dealClientFinancing20,
    dealVat21Required: order.dealVat21Required,
    dealServiceStartDeposit: order.dealServiceStartDeposit,
    dealEkki: order.dealEkki,
    equipmentRequired: order.equipmentRequired,
    equipmentDesired: order.equipmentDesired,
    note: order.note,
    status: order.status,
    offers: order.offers,
  };
}

export function b2bDemoOrderIsDirty(current: B2bDemoOrder, saved: B2bDemoOrder): boolean {
  return JSON.stringify(b2bDemoOrderPayload(current)) !== JSON.stringify(b2bDemoOrderPayload(saved));
}
