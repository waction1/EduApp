/** Deterministic: everything is derived from useCurrentFrame(). No useFrame, clock or randomness. */
import { ASSUMPTIONS, computeFrame, faNumber, project, videoState, type Camera, type SceneDoc } from "@danesh/shared";
import { SceneContents } from "@danesh/shared/render";
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import { useEffect, useLayoutEffect, useState } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

function Rig({ camera }: { camera: Camera }) {
  const three = useThree((s) => s.camera);
  useLayoutEffect(() => {
    three.position.set(...camera.position);
    three.lookAt(...camera.target);
    three.updateMatrixWorld();
  });
  return null;
}

function useFonts() {
  const [handle] = useState(() => delayRender("fonts"));
  useEffect(() => {
    Promise.all(
      (["Regular", "Bold"] as const).map((weight) =>
        new FontFace("Vazirmatn", `url(${staticFile(`Vazirmatn-FD-${weight}.ttf`)})`, { weight: weight === "Bold" ? "700" : "400" })
          .load()
          .then((face) => document.fonts.add(face)),
      ),
    ).then(() => continueRender(handle)).catch(cancelRender);
  }, [handle]);
}

export const SceneVideo = ({ scene }: { scene: SceneDoc }) => {
  useFonts();
  const frameNumber = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const state = videoState(scene, frameNumber / fps);
  const frame = computeFrame(scene, state.params, state.simTime);
  const chip = { background: "rgba(23,32,51,0.82)", color: "#fff", borderRadius: 10, padding: "4px 14px" };
  return (
    <AbsoluteFill style={{ backgroundColor: "#F0F2F8", fontFamily: "Vazirmatn", direction: "rtl" }}>
      <ThreeCanvas width={width} height={height} camera={{ fov: 45, near: 0.1, far: 1000 }}>
        <Rig camera={state.camera} />
        <SceneContents frame={frame} vectors={scene.interactions.vectors} />
      </ThreeCanvas>
      {[
        ...frame.nodes.filter((n) => n.label).map((n) => ({ key: n.id, text: n.label!, position: n.position })),
        ...state.labels.map((l, i) => ({ key: `label${i}`, text: l.text, position: l.position })),
      ].map((label) => {
        const at = project(state.camera, label.position, width, height);
        return at && (
          <div key={label.key} style={{ ...chip, position: "absolute", left: at.x, top: at.y - 46, transform: "translateX(-50%)", fontSize: 22, whiteSpace: "nowrap" }}>
            {label.text}
          </div>
        );
      })}
      <div style={{ position: "absolute", top: 20, right: 28, color: "#172033", fontSize: 34, fontWeight: 700 }}>{scene.title}</div>
      <div style={{ position: "absolute", top: 76, right: 28, color: "#4F5B73", fontSize: 20, maxWidth: 560 }}>{ASSUMPTIONS[scene.template]}</div>
      <div style={{ position: "absolute", top: 20, left: 24, color: "#172033", fontSize: 19, background: "rgba(255,255,255,0.85)", borderRadius: 10, padding: "6px 14px" }}>
        {frame.metrics.map((m) => <div key={m.id}>{`${m.label}: ${faNumber(m.value)} ${m.unit}`}</div>)}
      </div>
      <div style={{ position: "absolute", bottom: 26, width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
        {state.subtitles.map((s, i) => <div key={i} style={{ ...chip, fontSize: 30, maxWidth: 1100 }}>{s.text}</div>)}
      </div>
    </AbsoluteFill>
  );
};
