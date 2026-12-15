// Meters below a kilometer, else kilometers to one decimal: for nearby places
// and the AAO's proposed units.
export const formatDistance = (m: number) =>
  m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
