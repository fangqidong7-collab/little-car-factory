import * as THREE from 'three';

// 把 3D 场景拍成 PNG 小图，走离屏帧缓冲，不读主画布的 drawing buffer。
// Windows 浏览器 / 安卓学习机的 WebView 会在合成后清空主画布缓冲，直接 canvas.toDataURL() 会拍出空白图；
// 头一帧偶尔还没把着色器/场景画出来，读不到像素时会再渲染重试。
export function snapshot(renderer, scene, camera, w, h) {
  const rt = new THREE.WebGLRenderTarget(w, h, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: true,
    stencilBuffer: false,
  });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const prev = renderer.getRenderTarget();
  const gl = renderer.getContext();
  const buf = new Uint8Array(w * h * 4);
  renderer.compile(scene, camera);
  renderer.setRenderTarget(rt);
  for (let attempt = 0; attempt < 4; attempt++) {
    renderer.render(scene, camera);
    gl.finish(); // 等这一帧（含着色器链接）真的画完再读
    renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    let drawn = false;
    for (let i = 3; i < buf.length; i += 4) if (buf[i] > 8) { drawn = true; break; }
    if (drawn) break;
  }
  renderer.setRenderTarget(prev);
  rt.dispose();

  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  // WebGL 像素原点在左下，2D 画布在左上，逐行翻转
  for (let y = 0; y < h; y++) img.data.set(buf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}
