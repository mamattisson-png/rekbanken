// Ungefärliga koordinater för svenska travbanor (orten räcker för väder)
export const BANOR = {
  solvalla: [59.363, 17.947], 'åby': [57.637, 12.020], 'jägersro': [55.567, 13.073], 'bergsåker': [62.404, 17.252],
  romme: [60.468, 15.457], 'färjestad': [59.410, 13.574], eskilstuna: [59.356, 16.474], 'gävle': [60.689, 17.090],
  halmstad: [56.655, 12.875], kalmar: [56.690, 16.300], mantorp: [58.351, 15.290], 'örebro': [59.290, 15.180],
  axevalla: [58.390, 13.540], 'bollnäs': [61.343, 16.376], boden: [65.818, 21.660], dannero: [62.903, 17.800],
  lindesberg: [59.588, 15.230], 'rättvik': [60.886, 15.098], 'skellefteå': [64.739, 20.983], 'solänget': [63.294, 18.693],
  'umåker': [63.837, 20.270], visby: [57.628, 18.302], 'åmål': [59.052, 12.695], 'årjäng': [59.390, 12.138],
  'östersund': [63.180, 14.630], hagmyren: [61.783, 17.090], oviken: [63.020, 14.390], arvika: [59.655, 12.590],
  tingsryd: [56.525, 14.977], vaggeryd: [57.497, 14.140], hoting: [64.114, 16.226], lycksele: [64.598, 18.677],
  karlshamn: [56.170, 14.860], 'strömsholm': [59.522, 16.255], 'färjestad travbana': [59.410, 13.574]
};
export function banKoordinat(bana) {
  const k = String(bana || '').toLowerCase().replace(/travet|travbana|\s+/g, ' ').trim();
  return BANOR[k] || BANOR[k.split(' ')[0]] || null;
}
