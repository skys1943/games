// 預熱：把還沒出現過的東西也真的畫一次（只畫在角落一個像素），著色器、影子材質與模型都先送進顯示卡。
// renderer.compile 不會編影子用的材質，也不會上傳模型，少了這一步，喪鐘第一次落下時會卡住。

/** 讓藏起來的網格暫時看得到，回傳還原用的函式。燈不動：燈數一變，材質全部要重編。 */
export function reveal(scene) {
  const undo = [], show = (o) => { if (!o.visible) { o.visible = true; undo.push(() => { o.visible = false; }); } };
  const walk = (o, hidden) => {
    if (o.isLight && hidden && o.visible) { o.visible = false; undo.push(() => { o.visible = true; }); }
    if (o.isLight || (o.isSkinnedMesh && !o.skeleton)) return;
    hidden ||= !o.visible;
    show(o);
    if (o.isMesh) {
      const geo = o.geometry;
      if (o.frustumCulled) { o.frustumCulled = false; undo.push(() => { o.frustumCulled = true; }); }
      if (o.isInstancedMesh && o.count === 0) { o.count = 1; undo.push(() => { o.count = 0; }); }
      if (geo.isInstancedBufferGeometry && geo.instanceCount === 0) { geo.instanceCount = 1; undo.push(() => { geo.instanceCount = 0; }); }
    }
    for (const c of o.children) walk(c, hidden);
  };
  for (const c of scene.children) walk(c, false);
  return () => { while (undo.length) undo.pop()(); };
}

export function warm(renderer, scene, cam, target) {
  const back = reveal(scene), shadow = renderer.shadowMap, auto = shadow.autoUpdate;
  const view = target ? target.viewport : null, old = view?.clone();
  try {
    shadow.needsUpdate = true;
    if (view) view.set(0, 0, 1, 1); else renderer.setViewport(0, 0, 1, 1);
    renderer.setRenderTarget(target);
    renderer.render(scene, cam);
  } finally {
    if (view) view.copy(old);
    renderer.setRenderTarget(null);
    back();
    shadow.autoUpdate = auto; shadow.needsUpdate = true;
  }
}
