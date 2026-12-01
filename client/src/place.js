// Where the reader was in the result list, per history entry, so Back from a structure lands on the same row.
const KEEP = 50;
const places = new Map();

export function keepPlace(key, place) {
  places.delete(key);
  places.set(key, place);
  if (places.size > KEEP) places.delete(places.keys().next().value);
}

export const placeOf = (key) => places.get(key);
