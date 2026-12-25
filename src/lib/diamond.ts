export const fleet = {
  DA40: {
    name: "Diamond DA40 NG",
    aircraft: {
      "PH-TSG": [954.9, 2.479],
      "PH-TSH": [958.4, 2.481],
      "PH-TSM": [958.9, 2.481],
      "PH-TST": [969.4, 2.48],
    },
    min: 940,
    zfm: 1200,
    tom: 1280,
    ldg: 1216,
    capacity: 106,
    cruise: 25,
    climb: 31.5,
    descent: 16.5,
  },
  DA42: {
    name: "Diamond DA42 NG",
    aircraft: { "PH-TSZ": [1437, 2.429] },
    min: 1450,
    zfm: 1765,
    tom: 1900,
    ldg: 1805,
    capacity: 189.2,
    cruise: 49,
    climb: 63,
    descent: 33,
  },
} as const;
export type Diamond = keyof typeof fleet;
export const diamondModels = Object.keys(fleet) as Diamond[];
export function choice(model: Diamond) {
  const f = fleet[model];
  return {
    name: f.name,
    registrations: Object.keys(f.aircraft).join(" · "),
    imageSrc: "/aircraft/" + model.toLowerCase() + ".jpg",
  };
}
