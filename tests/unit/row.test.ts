import { describe, expect, it } from "vitest";
import { placesOf, readRowPhone, type RowPhone } from "../../src/features/wave/row";

const phone = (id: number, place: number, since: number, tapped = 0): RowPhone => ({
  id,
  place,
  since,
  tapped,
});

describe("the row of phones", () => {
  it("puts phones that all start on the left next to each other, in the order they came", () => {
    const places = placesOf([phone(7, 0, 30), phone(9, 0, 10), phone(8, 0, 20)]);
    expect([places.get(9), places.get(8), places.get(7)]).toEqual([0, 1, 2]);
  });

  it("keeps places that nobody else wants", () => {
    const places = placesOf([phone(1, 5, 1), phone(2, 2, 2), phone(3, 0, 3)]);
    expect(Object.fromEntries(places)).toEqual({ 1: 5, 2: 2, 3: 0 });
  });

  it("swaps two phones when one is put on the place of the other", () => {
    const before = [phone(1, 0, 1), phone(2, 1, 2), phone(3, 2, 3)];
    const after = placesOf([before[0]!, before[1]!, phone(3, 0, 3, 99)]);
    expect(Object.fromEntries(after)).toEqual({ 3: 0, 2: 1, 1: 2 });
  });

  it("does not trust what another phone publishes", () => {
    expect(readRowPhone(1, { place: 3, since: 1, tapped: 0 })).toEqual(phone(1, 3, 1));
    for (const bad of [undefined, null, {}, { place: 1e9, since: 1, tapped: 0 }]) {
      expect(readRowPhone(1, bad)).toBeNull();
    }
    expect(readRowPhone(1, { place: 1, since: NaN, tapped: 0 })).toBeNull();
  });
});
