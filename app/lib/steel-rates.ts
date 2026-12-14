// Qutlas steel rate sheet. Every price on /materials/steel is worked out from this file.
// All money is in naira, before VAT. Change a number here, push to main, and the site reprices itself.
//
// STARTING RATES: material costs were set from Nigerian market listings in December 2026
// (Jiji, Finelib and NaijaSabi price guides) and processing rates are estimates.
// Confirm or correct each one before relying on them.

export const steelRates = {
  // Cost of mild steel to Qutlas, per kg.
  materialPerKg: {
    sheet: 1450, // 1mm to 3mm sheet
    plate: 1300, // 4mm to 12mm plate
    angle: 1150,
    flat: 1150,
    tube: 1250, // square and rectangular hollow section
    pipe: 1250, // round pipe
  },

  // Plasma or laser cutting, per metre of cut, by sheet thickness (up to and including the key, in mm).
  cutPerMetre: [
    { upTo: 3, rate: 600 },
    { upTo: 6, rate: 900 },
    { upTo: 10, rate: 1400 },
    { upTo: 12, rate: 1800 },
  ],
  piercePerHole: 150, // each hole or cut-out start on a plasma or laser cutter

  // Saw cuts on lengths, per cut, by section weight in kg per metre.
  sawCut: [
    { upToKgPerM: 3, rate: 300 },
    { upToKgPerM: 8, rate: 500 },
    { upToKgPerM: Infinity, rate: 800 },
  ],
  mitreExtra: 0.5, // a 45 degree cut costs this much more than a square cut
  drillPerHole: 300, // drilled hole in a length

  // Press brake.
  bendPerBend: [
    { upTo: 3, rate: 500 },
    { upTo: 6, rate: 1000 },
  ],
  maxBendThickness: 6, // mm
  maxBendLength: 2500, // mm, longest edge the press brake can bend

  setupPerLine: 1000, // programming and handling, once for each line on an order
  primerPerKg: 120, // red oxide primer, brushed or sprayed

  margin: 0.25, // Qutlas margin on top of cost
  vat: 0.075,

  // Paystack local card and transfer fee, passed into the price.
  paystack: { percent: 0.015, flat: 100, flatWaivedUnder: 2500, cap: 2000 },

  minimumOrder: 10000, // smallest order the tool accepts, including VAT

  // Delivery in Abuja (FCT), by total weight in kg, including VAT.
  abujaDelivery: [
    { upToKg: 50, fee: 5000 },
    { upToKg: 200, fee: 10000 },
    { upToKg: 500, fee: 20000 },
    { upToKg: 1000, fee: 35000 },
  ],

  stock: {
    sheet: { width: 1220, length: 2440 }, // mm, standard 8 x 4 ft sheet
    barLength: 6000, // mm, standard length for angle, flat bar, tube and pipe
    kerf: 3, // mm lost in each saw cut
    nestAllowance: 0.15, // extra sheet area charged for spacing between parts
    keepOffcutFrom: 600, // mm; shorter offcuts are scrap and are charged, longer ones go back to stock
  },

  // Work time, in minutes, used to set the ready date.
  minutes: { perCutMetre: 2, perPierce: 0.2, perSawCut: 1.5, perBend: 1, perHole: 1, perLine: 15, perDay: 360 },
  orderCutoffHour: 14, // orders paid after 2pm Lagos time start the next working day
};

export type SteelRates = typeof steelRates;
