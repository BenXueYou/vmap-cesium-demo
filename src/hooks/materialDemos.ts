import type { Viewer } from "cesium";

export type CleanupFn = () => void;

export type MaterialDemo = {
  key: string;
  label: string;
  run: (viewer: Viewer) => CleanupFn;
};

export { entityMaterialDemos } from "./useMaterialDemos";
export { primitiveMaterialDemos } from "./usePrimitiveDemos";
export { entityCustomMaterialDemos } from "./useCustomMaterialDemos";
export { primitiveCustomMaterialDemos } from "./useCustomPrimitiveDemos";