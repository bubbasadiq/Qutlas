// Qutlas steel rate sheet. Every price on /materials/steel is worked out from this file.
// All money is in naira, before VAT. Change a number here, push to main, and the site reprices itself.
//
// How Qutlas works today, and what this file assumes:
// - Steel is bought from the market for each order. We pay for whole lengths and for sheet in quarter sheets.
// - Cutting, sawing and bending are done on rented machines. Each machine we use on an order costs a booking
//   (the owner's minimum charge) plus transport of the steel to that shop, on top of the per-metre or per-cut rate.
// - A contingency covers price moves between quote and purchase, diesel when the grid is down, and waiting time.
//
// STARTING RATES: material costs come from Nigerian market listings in December 2026 (Jiji, Finelib, NaijaSabi).
// Machine, transport and handling figures are estimates. Confirm or correct every one before launch.

export const steelRates = {
  updated: '2026-12-27', // shown to customers as the date prices were set; change it whenever you update rates

  // What we pay the market for mild steel, per kg.
  materialPerKg: {
    sheet: 1450, // 1mm to 3mm sheet
    plate: 1300, // 4mm to 12mm plate
    angle: 1150,
    flat: 1150,
    tube: 1250, // square and rectangular hollow section
    pipe: 1250, // round pipe
  },

  // Buying the steel for an order: one trip to the market and loading.
  sourcing: { trip: 8000, handlingPerKg: 15 },

  // Each rented machine used on an order: the owner's minimum booking, plus moving the steel there and back.
  machines: {
    cutter: { name: 'Plasma or laser cutter', booking: 15000, transport: 6000 },
    saw: { name: 'Saw', booking: 5000, transport: 4000 },
    brake: { name: 'Press brake', booking: 10000, transport: 6000 },
  },
  // Share of each booking one order carries. 1 means every order pays a full booking.
  bookingShare: 1,

  // Shared cut day: small orders are cut together on one day a week, and split the market trip and the machine bookings.
  // An order pays for the part of the day it uses, and never less than `share`. Qutlas pays whatever the day's orders do not cover,
  // so raise `share` if the days run half empty and lower it once they fill up.
  sharedDay: {
    weekday: 4, // Thursday (0 is Sunday). A public holiday moves it to the next working day.
    share: 0.34, // the least one order pays towards the trip and bookings: 0.34 is three small orders to a day
    fullMinutes: 180, // machine time that makes an order a full booking of its own
  },

  // Rates the machine owner charges for the work itself.
  cutPerMetre: [
    // plasma or laser cutting per metre of cut, by sheet thickness in mm (up to and including)
    { upTo: 3, rate: 600 },
    { upTo: 6, rate: 900 },
    { upTo: 10, rate: 1400 },
    { upTo: 12, rate: 1800 },
  ],
  piercePerHole: 150, // each hole or cut-out start on the cutter
  sawCut: [
    // per cut, by section weight in kg per metre
    { upToKgPerM: 3, rate: 300 },
    { upToKgPerM: 8, rate: 500 },
    { upToKgPerM: Infinity, rate: 800 },
  ],
  mitreExtra: 0.5, // a 45 degree cut costs this much more than a square cut
  drillPerHole: 300, // drilled by our own team with a hand drill, no machine booking
  bendPerBend: [
    { upTo: 3, rate: 500 },
    { upTo: 6, rate: 1000 },
  ],
  maxBendThickness: 6, // mm
  maxBendLength: 2500, // mm, longest edge the press brake can bend

  // Joining, set by Bubba on 27 December 2026. These are what the customer pays before VAT. No contingency or margin goes on top.
  joining: { weldPerMetre: 200, perRivet: 150, perBoltHole: 150, perWoodJoint: 150 },

  primerPerKg: 120, // red oxide primer, applied by our team

  contingency: 0.08, // price moves, diesel during outages, waiting at the machine shop
  margin: 0.25, // Qutlas margin on top of all costs
  vat: 0.075,

  // Paystack local card and transfer fee, passed into the price.
  paystack: { percent: 0.015, flat: 100, flatWaivedUnder: 2500, cap: 2000 },

  minimumOrder: 20000, // smallest order the tool accepts, including VAT

  // Delivery in Abuja (FCT), by total weight in kg, including VAT.
  abujaDelivery: [
    { upToKg: 50, fee: 5000 },
    { upToKg: 200, fee: 10000 },
    { upToKg: 500, fee: 20000 },
    { upToKg: 1000, fee: 35000 },
  ],

  stock: {
    sheet: { width: 1220, length: 2440 }, // mm, standard 8 x 4 ft sheet
    sheetBuyStep: 4, // sheet is charged in quarter sheets (1220 x 610mm)
    barLength: 6000, // mm, lengths are bought and charged whole
    kerf: 3, // mm lost in each saw cut
    nestAllowance: 0.15, // spacing between parts on the sheet
    cutTolerance: 1.5, // mm a part may finish under size, so half a sheet can still be cut from a sheet
  },

  // Lead time, in working days and minutes of machine time.
  days: { sourcing: 1, perMachine: 1, buffer: 1, primer: 1, delivery: 1 },
  minutes: { perCutMetre: 2, perPierce: 0.2, perSawCut: 1.5, perBend: 1, perHole: 1, perDay: 360 },
  joiningMinutes: { perWeldMetre: 15, perRivet: 1, perBoltHole: 1, perWoodJoint: 20 }, // our estimates, only used for the date we promise. At least one day is added
  orderCutoffHour: 12, // orders paid after noon Lagos time start the next working day
};

export type SteelRates = typeof steelRates;
