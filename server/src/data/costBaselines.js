// Baseline first-year costs (USD) for an international Master's student at a
// PUBLIC university, moderate lifestyle. Used when the AI cost estimate is
// unavailable, and labelled "GradBridge baseline table" wherever it is shown.
//
// Sources: typical figures from official university fee pages, government
// visa-fee pages and student cost-of-living guides. Reviewed 2026-12.
// Country-level averages — a specific city can differ a lot (e.g. Toronto vs
// Halifax), which is exactly why the AI estimate is tried first.
export const BASELINES_REVIEWED = "2026-12";

export const LIFESTYLE_LIVING_FACTOR = { frugal: 0.8, moderate: 1, comfortable: 1.3 };

const costBaselines = {
  Canada:           { currencyLocal: "CAD", tuitionPerYear: 22000, visaFees: 180,  flightOneWay: 1300, healthInsurancePerYear: 900,  housingDeposit: 1200, monthlyLiving: 1500 },
  "United States":  { currencyLocal: "USD", tuitionPerYear: 28000, visaFees: 535,  flightOneWay: 1400, healthInsurancePerYear: 2500, housingDeposit: 1500, monthlyLiving: 1700 },
  "United Kingdom": { currencyLocal: "GBP", tuitionPerYear: 24000, visaFees: 1650, flightOneWay: 900,  healthInsurancePerYear: 0,    housingDeposit: 1000, monthlyLiving: 1500 },
  Australia:        { currencyLocal: "AUD", tuitionPerYear: 30000, visaFees: 1300, flightOneWay: 1100, healthInsurancePerYear: 600,  housingDeposit: 1400, monthlyLiving: 1600 },
  Germany:          { currencyLocal: "EUR", tuitionPerYear: 700,   visaFees: 85,   flightOneWay: 900,  healthInsurancePerYear: 1500, housingDeposit: 900,  monthlyLiving: 1100 },
  Japan:            { currencyLocal: "JPY", tuitionPerYear: 5500,  visaFees: 30,   flightOneWay: 800,  healthInsurancePerYear: 200,  housingDeposit: 1000, monthlyLiving: 1000 },
  Malaysia:         { currencyLocal: "MYR", tuitionPerYear: 6000,  visaFees: 600,  flightOneWay: 350,  healthInsurancePerYear: 200,  housingDeposit: 400,  monthlyLiving: 600 },
  Sweden:           { currencyLocal: "SEK", tuitionPerYear: 14000, visaFees: 150,  flightOneWay: 900,  healthInsurancePerYear: 300,  housingDeposit: 800,  monthlyLiving: 1100 },
  Netherlands:      { currencyLocal: "EUR", tuitionPerYear: 17000, visaFees: 230,  flightOneWay: 900,  healthInsurancePerYear: 1300, housingDeposit: 1000, monthlyLiving: 1300 },
};

export default costBaselines;
