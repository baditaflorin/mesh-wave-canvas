import { MAX_PLACES } from "../wave/row";

type Props = {
  myIndex: number;
  onMyIndexChange: (next: number) => void;
  speed: number;
  onSpeedChange: (next: number) => void;
};

export function SettingsExtras({ myIndex, onMyIndexChange, speed, onSpeedChange }: Props) {
  return (
    <>
      <label>
        <span>This phone's position (1 = leftmost)</span>
        <input
          type="number"
          min={1}
          max={MAX_PLACES}
          value={myIndex + 1}
          onChange={(e) =>
            onMyIndexChange(Math.max(0, Math.min(MAX_PLACES, Number(e.target.value)) - 1))
          }
        />
      </label>

      <label>
        <span>Wave speed (px/s) ({speed})</span>
        <input
          type="range"
          min={100}
          max={1500}
          step={50}
          value={speed}
          onChange={(e) => onSpeedChange(Number(e.target.value))}
        />
      </label>
    </>
  );
}
