import type { SceneDoc } from "@danesh/shared";
import { Composition, registerRoot } from "remotion";
import { SceneVideo } from "./SceneVideo";

const Root = () => (
  <Composition
    id="scene"
    component={SceneVideo}
    width={1280}
    height={720}
    fps={30}
    durationInFrames={30}
    defaultProps={{ scene: null as unknown as SceneDoc }}
    calculateMetadata={({ props }) => ({
      fps: props.scene.video.fps,
      durationInFrames: Math.round(props.scene.video.duration * props.scene.video.fps),
    })}
  />
);

registerRoot(Root);
