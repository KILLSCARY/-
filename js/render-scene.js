import * as THREE from "./vendor/three.module.js";

// Three.js обновляет матрицы даже у невидимых веток. В игре это целые
// выключенные районы и запасные NPC. Сохраняем матрицу корня (он может быть
// целью света), а его содержимое обновится один раз при появлении.
// При обычном кадре НЕ передаём force=true в видимых детей, чтобы matrixAutoUpdate=false реально экономил CPU.
export class RenderScene extends THREE.Scene {
    updateMatrixWorld(force) {
        if (this.matrixAutoUpdate) this.updateMatrix();
        if (this.matrixWorldNeedsUpdate || force) {
            if (this.parent === null) this.matrixWorld.copy(this.matrix);
            else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
            this.matrixWorldNeedsUpdate = false;
            force = true;
        }
        for (const child of this.children) {
            if (!child.visible && child.isGroup) {
                child.updateWorldMatrix(false, false);
                child.userData._hiddenDirty = true;
            } else if (child.userData?._hiddenDirty) {
                child.userData._hiddenDirty = false;
                child.updateMatrixWorld(true);
            } else {
                child.updateMatrixWorld(force);
            }
        }
    }
}
