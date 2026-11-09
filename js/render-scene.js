import * as THREE from "./vendor/three.module.js";

// Three.js обновляет матрицы даже у невидимых веток. В игре это целые
// выключенные районы и запасные NPC. Сохраняем матрицу корня (он может быть
// целью света), а его содержимое обновится перед первым видимым кадром.
export class RenderScene extends THREE.Scene {
    updateMatrixWorld() {
        this.updateWorldMatrix(false, false);
        this.matrixWorldNeedsUpdate = false;
        for (const child of this.children) {
            if (!child.visible && child.isGroup) child.updateWorldMatrix(false, false);
            else child.updateMatrixWorld(true);
        }
    }
}
