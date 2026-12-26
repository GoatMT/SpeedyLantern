/**
 * Render a small number of cube faces each frame. Babylon's public RTT.render()
 * renders all six faces together, so this wrapper uses the same internal
 * single-face primitive used by RTT.render(), while keeping probe lifecycle
 * and face transforms managed by ReflectionProbe.
 */
export function createStaggeredCubeUpdater(scene, probe, facesPerFrame = 1) {
  const target = probe?.cubeTexture;
  const renderer = target?._objectRenderer;
  if (!target?.isCube || !renderer || typeof target._renderToTarget !== 'function') return null;
  let nextFace = 0;
  const count = Math.max(1, Math.min(2, Math.trunc(facesPerFrame)));
  return () => {
    renderer.prepareRenderList();
    target.onBeforeBindObservable.notifyObservers(target);
    renderer.initRender(target.getRenderWidth(), target.getRenderHeight());
    try {
      for (let i = 0; i < count; i++) {
        scene.incrementRenderId();
        target._renderToTarget(nextFace, false, false);
        scene.resetCachedMaterial();
        nextFace = (nextFace + 1) % 6;
      }
    } finally {
      target.onAfterUnbindObservable.notifyObservers(target);
      renderer.finishRender();
    }
  };
}
