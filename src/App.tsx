import { useEffect, useState } from "react";
import { MeshShell, initialMeshRoomId } from "@baditaflorin/mesh-common";
import { WaveCanvas } from "./features/wave/WaveCanvas";
import { MAX_PLACES } from "./features/wave/row";
import { SettingsExtras } from "./features/settings/SettingsExtras";
import { appConfig } from "./shared/config";

const STORAGE = {
  room: `${appConfig.storagePrefix}:room`,
  myIndex: `${appConfig.storagePrefix}:myIndex`,
  speed: `${appConfig.storagePrefix}:speed`,
};

export function App() {
  const [roomId, setRoomId] = useState(() => initialMeshRoomId(appConfig));
  // Where this phone lies in the row, and when its owner said so (0: the app chose it).
  const [place, setPlace] = useState(() => {
    const saved = Number(localStorage.getItem(STORAGE.myIndex));
    return { index: saved > 0 && saved < MAX_PLACES ? Math.floor(saved) : 0, tapped: 0 };
  });
  const [speed, setSpeed] = useState(() =>
    Math.max(50, Number(localStorage.getItem(STORAGE.speed) ?? "500")),
  );

  useEffect(() => {
    localStorage.setItem(STORAGE.room, roomId);
  }, [roomId]);
  useEffect(() => {
    localStorage.setItem(STORAGE.speed, String(speed));
  }, [speed]);

  const choosePlace = (index: number) => {
    localStorage.setItem(STORAGE.myIndex, String(index));
    setPlace({ index, tapped: Date.now() });
  };

  return (
    <MeshShell
      config={appConfig}
      roomId={roomId}
      onRoomChange={setRoomId}
      settingsExtras={
        <SettingsExtras
          myIndex={place.index}
          onMyIndexChange={choosePlace}
          speed={speed}
          onSpeedChange={setSpeed}
        />
      }
    >
      <WaveCanvas
        roomId={roomId}
        myIndex={place.index}
        tapped={place.tapped}
        onPlace={choosePlace}
        onMoved={(index) => setPlace({ index, tapped: 0 })}
        speedPxPerSec={speed}
      />
    </MeshShell>
  );
}
