import { useEffect, useMemo, useRef, useState } from "react";
import { createRoomSync } from "../sync/yjsRoom";
import { createClockSync } from "../sync/clockSync";
import { maybeFetchTurnCredentials } from "../sync/iceConfig";
import { RowMap } from "./RowMap";
import { placesOf, readRowPhone, type RowPhone } from "./row";

type Awareness = {
  clientID: number;
  setLocalStateField: (key: string, value: unknown) => void;
  getStates: () => Map<number, Record<string, unknown>>;
  on: (event: string, cb: () => void) => void;
  off: (event: string, cb: () => void) => void;
};

type Ripple = {
  id: string;
  originIndex: number;
  // Where the finger was, counted in phones from the left end of the row: 2.5 is the middle of
  // the third phone. Does not depend on how many phones there are, so phones that come or leave
  // do not move a ripple.
  at: number;
  // The same, 0-1 along the row as it was then.
  x: number;
  y: number;
  t0: number;
  hue: number;
};

type Props = {
  roomId: string;
  myIndex: number;
  /** When the owner put the phone on this place; 0 if the app did. */
  tapped: number;
  /** The owner tapped a place on the map. */
  onPlace: (index: number) => void;
  /** Another phone has this place now, so this one has moved. */
  onMoved: (index: number) => void;
  speedPxPerSec: number;
};

const RIPPLE_LIFETIME_MS = 6000;

// Ripples come from a shared Y.Array — any connected peer can push arbitrary
// JSON into it (not just via onTap; a peer's devtools console can call
// `mesh.ripples.push([...])` directly). Treat every entry as untrusted input:
// a non-finite `t0`/`at`/`y` (NaN, Infinity, wrong type) would otherwise
// compute a non-finite `age`, which the lifetime/GC checks below can never
// see as ">RIPPLE_LIFETIME_MS" — so a single malformed entry becomes
// permanent, un-collectable garbage in the shared doc for every peer, forever.
function isFiniteRipple(r: unknown): r is Ripple {
  if (!r || typeof r !== "object") return false;
  const { at, y, t0 } = r as Partial<Ripple>;
  return (
    typeof at === "number" &&
    Number.isFinite(at) &&
    typeof y === "number" &&
    Number.isFinite(y) &&
    typeof t0 === "number" &&
    Number.isFinite(t0)
  );
}

export function WaveCanvas({ roomId, myIndex, tapped, onPlace, onMoved, speedPxPerSec }: Props) {
  const [armed, setArmed] = useState(false);
  const [peers, setPeers] = useState(0);
  const [rippleCount, setRippleCount] = useState(0);
  const [others, setOthers] = useState<number[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ripplesRef = useRef<Ripple[]>([]);

  const mesh = useMemo(() => {
    if (!armed) return null;
    const room = createRoomSync(roomId);
    const clock = createClockSync(room.provider);
    const ripples = room.doc.getArray<Ripple>("ripples");
    return { room, clock, ripples, since: Date.now() };
  }, [armed, roomId]);

  useEffect(() => {
    if (!armed) return;
    void maybeFetchTurnCredentials();
  }, [armed]);

  useEffect(() => {
    return () => {
      mesh?.clock.destroy();
      mesh?.room.provider?.destroy();
    };
  }, [mesh]);

  useEffect(() => {
    if (!mesh) return undefined;
    const update = () => {
      ripplesRef.current = mesh.ripples.toArray().filter(isFiniteRipple);
      // Reflect the shared-array length reactively. This fires on every Yjs
      // change — including ripples a remote peer pushed — so the HUD count
      // and the `data-ripple-count` test hook update the instant a peer's
      // tap crosses the mesh, not only on the incidental 500ms peer-poll
      // re-render.
      setRippleCount(ripplesRef.current.length);
    };
    mesh.ripples.observe(update);
    update();
    return () => mesh.ripples.unobserve(update);
  }, [mesh]);

  useEffect(() => {
    if (!mesh) return undefined;
    const i = setInterval(() => setPeers(mesh.clock.peerCount()), 500);
    return () => clearInterval(i);
  }, [mesh]);

  // Tell the others where this phone lies, and see where they lie.
  useEffect(() => {
    if (!mesh?.room.provider) return undefined;
    const awareness = (mesh.room.provider as unknown as { awareness: Awareness }).awareness;
    const read = () => {
      const phones: RowPhone[] = [];
      awareness.getStates().forEach((state, id) => {
        const phone = readRowPhone(id, state["row"]);
        if (phone) phones.push(phone);
      });
      const places = placesOf(phones);
      const mine = places.get(awareness.clientID);
      if (mine !== undefined && mine !== myIndex) onMoved(mine);
      places.delete(awareness.clientID);
      const next = [...places.values()].sort((a, b) => a - b);
      setOthers((prev) => (prev.join() === next.join() ? prev : next));
    };
    awareness.setLocalStateField("row", { place: myIndex, since: mesh.since, tapped });
    read();
    awareness.on("change", read);
    return () => awareness.off("change", read);
    // `onMoved` is a new function on every render of App and always does the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mesh, myIndex, tapped]);

  // Render loop
  useEffect(() => {
    if (!mesh) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let frame = 0;
    let lastSize = { w: 0, h: 0 };

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w !== lastSize.w || h !== lastSize.h) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx.scale(dpr, dpr);
        lastSize = { w, h };
      }

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#080816";
      ctx.fillRect(0, 0, w, h);

      const t = mesh.clock.meshNow();
      const alive: Ripple[] = [];

      for (const r of ripplesRef.current) {
        const age = t - r.t0;
        if (age > RIPPLE_LIFETIME_MS) continue;
        alive.push(r);
        if (age < 0) continue;

        const radius = (age / 1000) * speedPxPerSec;
        // My phone shows the part of the row from myIndex to myIndex + 1.
        const localX = (r.at - myIndex) * w;
        const localY = r.y * h;

        const fade = 1 - age / RIPPLE_LIFETIME_MS;
        for (let ring = 0; ring < 4; ring++) {
          const ringRadius = radius - ring * 60;
          if (ringRadius <= 0) continue;
          // Bright until late in its life: the last phone of a long row sees only old rings.
          const strength = Math.sqrt(fade) * (1 - ring * 0.18);
          ctx.beginPath();
          ctx.arc(localX, localY, ringRadius, 0, Math.PI * 2);
          // A wide soft band under a narrow bright line, to be seen at arm's length.
          ctx.strokeStyle = `hsla(${r.hue}, 95%, 55%, ${0.35 * strength})`;
          ctx.lineWidth = 26;
          ctx.stroke();
          ctx.strokeStyle = `hsla(${r.hue}, 100%, 72%, ${strength})`;
          ctx.lineWidth = 7;
          ctx.stroke();
        }
        // bright center while young
        if (age < 800) {
          ctx.beginPath();
          const centerR = 14 * (1 - age / 800);
          ctx.arc(localX, localY, centerR, 0, Math.PI * 2);
          ctx.fillStyle = `hsla(${r.hue}, 90%, 70%, ${0.6 * fade})`;
          ctx.fill();
        }
      }

      // Phone edge markers — left and right strips show neighbor index
      ctx.fillStyle = "rgba(255,255,255,0.04)";
      ctx.fillRect(0, 0, 2, h);
      ctx.fillRect(w - 2, 0, 2, h);

      frame = requestAnimationFrame(draw);
    };

    draw();

    // Trim dead ripples occasionally
    const gc = setInterval(() => {
      if (!mesh) return;
      const t = mesh.clock.meshNow();
      const arr = mesh.ripples.toArray();
      mesh.room.doc.transact(() => {
        // Delete precisely the dead/malformed entries by index, scanning
        // back-to-front so each delete doesn't shift the index of entries
        // still to be checked.
        //
        // The array's front-to-back order is Yjs insertion (causal) order,
        // not necessarily age order — concurrent taps from two peers with
        // slightly different mesh-clock offsets, or a merge after a
        // reconnect, can land an older `t0` behind a younger one. The
        // previous implementation counted how many entries were dead and
        // deleted that many from the front (`delete(0, dead)`), which
        // silently assumed index order === age order: it could delete a
        // live, freshly-tapped ripple (cutting its animation short for
        // every peer) while an actually-dead entry further back survived.
        // Also purge entries `isFiniteRipple` rejects (NaN/Infinity/wrong
        // type `t0`), which otherwise never satisfy `t - t0 > LIFETIME`
        // and would sit in the shared doc forever.
        for (let i = arr.length - 1; i >= 0; i--) {
          const r = arr[i];
          const isDead = !isFiniteRipple(r) || t - r.t0 > RIPPLE_LIFETIME_MS;
          if (isDead) mesh.ripples.delete(i, 1);
        }
      });
    }, 5000);

    return () => {
      cancelAnimationFrame(frame);
      clearInterval(gc);
    };
  }, [mesh, myIndex, speedPxPerSec]);

  // The row is as long as it has to be: to the last phone, with a place for everybody here.
  const rowLength = Math.max(others.length, myIndex, ...others) + 1;

  const onTap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!mesh) return;
    const rect = (e.target as HTMLElement).getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    const at = myIndex + localX / rect.width;
    const y = localY / rect.height;
    // A zero-size rect (canvas tapped before layout has settled) would
    // divide-by-zero into Infinity/NaN here. Never write a non-finite ripple
    // into the shared doc — see isFiniteRipple's comment for why that's
    // effectively permanent garbage once it lands in the CRDT array.
    if (!Number.isFinite(at) || !Number.isFinite(y)) return;
    const ripple: Ripple = {
      id: crypto.randomUUID(),
      originIndex: myIndex,
      at,
      x: at / rowLength,
      y,
      t0: mesh.clock.meshNow(),
      hue: Math.floor(Math.random() * 360),
    };
    mesh.ripples.push([ripple]);
  };

  if (!armed) {
    return (
      <div className="wave-arm">
        <h1>mesh-wave-canvas</h1>
        <p>
          Lay your phones in a row and connect them all. On the small map at the bottom, tap the
          place of each phone. Then tap any phone and a ripple expands across all phones as if they
          were one continuous canvas.
        </p>
        <button type="button" className="wave-arm-button" onClick={() => setArmed(true)}>
          Connect to mesh
        </button>
      </div>
    );
  }

  return (
    <div className="wave-stage" data-ripple-count={rippleCount}>
      <canvas ref={canvasRef} className="wave-canvas" onPointerDown={onTap} />
      <div className="wave-hud">
        phone {myIndex + 1} of {rowLength} · {peers + 1} connected · {rippleCount}{" "}
        {rippleCount === 1 ? "ripple" : "ripples"}
      </div>
      {peers === 0 ? (
        <div className="wave-solo-hint">
          Tap anywhere to start a ripple. Tap Invite and scan the code with another phone, then lay
          them side by side — the wave flows across the gap.
        </div>
      ) : null}
      {peers > 0 && rowLength > 1 ? (
        <RowMap length={rowLength} mine={myIndex} taken={others} onPlace={onPlace} />
      ) : null}
    </div>
  );
}
