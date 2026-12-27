// The kits rate on Puzsq's scale, where a declared ★n sits at n: 0.50–5.49, ★n = n−0.50 … n+0.49.
// The solver shows that value plus 0.5, so that ★n reads n.00–n.99 (1.00–5.99) and the stars are
// the integer part. `raw.rating_hundredths` stays on the kits' scale.
export const RATING_MIN = 1;
export const RATING_MAX = 5.99;

export function shownRating(hundredths) {
  return (hundredths + 50) / 100;
}

export function starsOf(rating) {
  return Math.min(5, Math.max(1, Math.floor(rating)));
}
