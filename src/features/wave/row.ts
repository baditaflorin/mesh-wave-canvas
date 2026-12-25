/** The longest row the app draws. */
export const MAX_PLACES = 20;

/** One phone of the room: the place it holds (0 = leftmost), and since when. */
export type RowPhone = {
  id: number;
  place: number;
  since: number;
  /** When its owner put it there by hand; 0 if nobody did. */
  tapped: number;
};

/**
 * Who lies where. No two phones share a place: the one that was put there by hand last keeps it,
 * then the one that came first, and the other goes to the first free place. So a tap on a place
 * that is in use swaps the two phones, and a new phone does not start on top of another. Every
 * phone works this out from the same shared list, so they all agree.
 */
export function placesOf(phones: RowPhone[]): Map<number, number> {
  const inOrder = [...phones].sort(
    (a, b) => b.tapped - a.tapped || a.since - b.since || a.id - b.id,
  );
  const places = new Map<number, number>();
  const taken = new Set<number>();
  const put = (id: number, place: number) => {
    places.set(id, place);
    taken.add(place);
  };
  for (const { id, place } of inOrder) if (!taken.has(place)) put(id, place);
  for (const { id } of inOrder) {
    if (places.has(id)) continue;
    let free = 0;
    while (taken.has(free)) free++;
    put(id, free);
  }
  return places;
}

/** Another phone can publish anything: read only what is a place in the row. */
export function readRowPhone(id: number, value: unknown): RowPhone | null {
  const v = (value ?? {}) as Partial<RowPhone>;
  const isPlace = Number.isInteger(v.place) && v.place! >= 0 && v.place! < MAX_PLACES;
  if (!isPlace || !Number.isFinite(v.since) || !Number.isFinite(v.tapped)) return null;
  return { id, place: v.place!, since: v.since!, tapped: v.tapped! };
}
