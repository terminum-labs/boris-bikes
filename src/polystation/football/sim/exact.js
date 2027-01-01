// Sines, roots and powers that come out the same to the last bit on every machine. Browsers each work out Math.sin and its
// kin in their own way, and a match played on two computers at once would slowly drift apart. Adding, multiplying, dividing
// and Math.sqrt are exact everywhere, so everything here is made of those. The series are those of fdlibm.
const HALF = 1.5707963267341256, HALF_REST = 6.077100506506192e-11; // a quarter turn, in two parts
const LN2 = 0.6931471803691238, LN2_REST = 1.9082149292705877e-10;

const sine = (x) => { const z = x * x; return x + x * z * (-0.16666666666666632 + z * (0.00833333333332249 + z * (-0.0001984126982985795 + z * (0.0000027557313707070068 + z * (-2.5050760253406863e-8 + z * 1.58969099521155e-10))))); };
const cosine = (x) => { const z = x * x; return 1 - z / 2 + z * z * (0.0416666666666666 + z * (-0.001388888888887411 + z * (0.00002480158728947673 + z * (-2.7557314351390663e-7 + z * (2.087572321298175e-9 + z * -1.1359647557788195e-11))))); };

function round(x, quarter) {
  const n = Math.floor(x / 1.5707963267948966 + 0.5), r = x - n * HALF - n * HALF_REST, q = (((n + quarter) % 4) + 4) % 4;
  return q === 0 ? sine(r) : q === 1 ? cosine(r) : q === 2 ? -sine(r) : -cosine(r);
}
export const sin = (x) => round(x, 0);
export const cos = (x) => round(x, 1);

export const hypot = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z);

const FROM = [0, 0.4636476090008061, 0.7853981633974483, 0.982793723247329, 1.5707963267948966]; // atan of 0, 1/2, 1, 3/2 and no end
function arc(x) { // x >= 0
  let k = 0;
  if (x >= 2.4375) { k = 4; x = -1 / x; } else if (x >= 1.1875) { k = 3; x = (x - 1.5) / (1 + 1.5 * x); } else if (x >= 0.6875) { k = 2; x = (x - 1) / (x + 1); } else if (x >= 0.4375) { k = 1; x = (2 * x - 1) / (2 + x); }
  const z = x * x, w = z * z;
  const a = z * (0.3333333333333293 + w * (0.14285714272503466 + w * (0.09090887133436507 + w * (0.06661073137387531 + w * (0.049768779946159324 + w * 0.016285820115365782)))));
  const b = w * (-0.19999999999876483 + w * (-0.11111110405462356 + w * (-0.0769187620504483 + w * (-0.058335701337905735 + w * -0.036531572744216916))));
  return FROM[k] + (x - x * (a + b));
}
export function atan2(y, x) {
  if (x === 0 && y === 0) return 0;
  const a = x === 0 ? FROM[4] : arc(Math.abs(y / x)), b = x < 0 ? Math.PI - a : a;
  return y < 0 ? -b : b;
}

export function exp(x) {
  if (x < -700) return 0;
  const n = Math.floor(x / 0.6931471805599453 + 0.5), r = x - n * LN2 - n * LN2_REST;
  let sum = 1; for (let i = 14; i > 0; i--) sum = 1 + (sum * r) / i;
  for (let i = Math.abs(n); i > 0; i--) sum = n > 0 ? sum * 2 : sum / 2;
  return sum;
}
function ln(x) { // x > 0
  let n = 0; while (x > 1.4142135623730951) { x /= 2; n++; } while (x < 0.7071067811865476) { x *= 2; n--; }
  const s = (x - 1) / (x + 1), z = s * s; let sum = 0; for (let i = 21; i > 0; i -= 2) sum = sum * z + 1 / i;
  return n * 0.6931471805599453 + 2 * s * sum;
}
export const pow = (x, k) => (x > 0 ? exp(k * ln(x)) : 0);
