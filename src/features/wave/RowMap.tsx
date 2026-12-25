import { useState, type PointerEvent } from "react";

type Props = {
  /** How many places the row has. */
  length: number;
  mine: number;
  taken: number[];
  onPlace: (place: number) => void;
};

/** The table seen from above. Tap the place of this phone, or drag its dot there. */
export function RowMap({ length, mine, taken, onPlace }: Props) {
  const [dragged, setDragged] = useState<number | null>(null);
  const shown = dragged ?? mine;

  const follow = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const place = Math.floor(((e.clientX - rect.left) / rect.width) * length);
    setDragged(Math.max(0, Math.min(length - 1, place)));
  };
  const drop = () => {
    if (dragged !== null) onPlace(dragged);
    setDragged(null);
  };

  return (
    <div className="wave-map">
      <p>Where does this phone lie? Tap its place.</p>
      <div
        className="wave-map-row"
        role="group"
        aria-label="The row of phones, seen from above"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          follow(e);
        }}
        onPointerMove={(e) => {
          if (dragged !== null) follow(e);
        }}
        onPointerUp={drop}
        onPointerCancel={() => setDragged(null)}
      >
        {Array.from({ length }, (_, place) => (
          <button
            key={place}
            type="button"
            className={taken.includes(place) ? "is-taken" : ""}
            aria-label={`Place ${place + 1}`}
            aria-pressed={place === shown}
            onClick={() => onPlace(place)}
          >
            <span>{place + 1}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
