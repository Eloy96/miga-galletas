(() => {
  'use strict';

  const space = document.getElementById('cookie-space');
  const turn = document.getElementById('cookie-turn');
  const photo = document.getElementById('hero-cookie');
  if (!space || !turn || !photo) return;

  // Measured polar outlines of the four photographed cookies. Keeping these small
  // profiles in the model also allows direct-from-disk previews with opaque origins.
  const outlines = {
    classic: 'zMnLzM3R0c/RzczKx8fHx8bIx8vIx8zMzcbEx8vMzMjKxsfKy8nKys/R0tPT09PRz87Nzc3OzM3KycbGxcO+vbu5vL7AwsPDw8PEw8S+vMDCxMbHxsjHx8bIysfEvbzAxs3R0c/Kzc3Nz9HU1NDPzw==',
    cacao: 'zs/OztHNz9LT1NXX19XRzMfKy8zPzs7Ly83MzcvLzc3LyMrKy8vLzc3KzM7LxsvMzMvIx8bLy8zMycbEwcC/vL2+vr6+ur2/wcK+v8LCw8bCv8LExcfIycjIxsHCvL/BwsDCxMXGwsfIycnIysrMzA==',
    pistacho: 'zMzOzcvLycvMzMjKycrKy8vMzMzJxsjKycfHxsnKysjIx8fIyMjJyMjIycrDyM/R0tPU1c/QzM3MzcvHxcbEwr2/v77AwMDAwsHCw8THx8TFxcbIysrJysnGvLnEyMnHx8bFxcXEw8TFy8zO0M7HzQ==',
    velvet: 'z8/Mzc7OzszLysrLysjHyszLysjHx8bKy8jIx8jIyMbHxsfIyc3Oz87Pz9DO0c3Qz9HRzc7R09LQzM/OzMXFwsbFxcXBvbu5t7rAxMTFxsXEvMLGxsbGxsXGyMbCxcbHyMrJwMfMzdDP0NLQ0tDQzw=='
  };
  const crustColors = {
    classic: [192, 124, 58], cacao: [97, 49, 33],
    pistacho: [181, 148, 74], velvet: [156, 52, 38]
  };
  const slices = 112;
  const tau = Math.PI * 2;
  const surface = document.createElement('canvas');
  surface.setAttribute('aria-hidden', 'true');
  surface.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none';
  turn.append(surface);
  let context = surface.getContext('2d');
  let product = { image: photo.getAttribute('src'), name: photo.alt };
  let model, fallback;
  let yaw = 0, pitch = 0, frame = 0, pointer = null;

  const canvas = (width, height) => {
    const sheet = document.createElement('canvas');
    sheet.width = width;
    sheet.height = height;
    return sheet;
  };

  function outlineFor(flavor) {
    if (outlines[flavor]) return Array.from(atob(outlines[flavor]), value => value.charCodeAt(0) / 215);
    const radii = Array(slices).fill(.96);
    try {
      const sample = canvas(160, 160).getContext('2d', { willReadFrequently: true });
      sample.drawImage(photo, 0, 0, 160, 160);
      const pixels = sample.getImageData(0, 0, 160, 160).data;
      if (pixels[3] > 200) return radii;
      for (let i = 0; i < slices; i++) {
        const a = tau * i / slices;
        for (let radius = 1.14; radius > .15; radius -= .009) {
          const x = Math.floor(80 + 80 * Math.cos(a) * radius);
          const y = Math.floor(80 + 80 * Math.sin(a) * radius);
          if (x >= 0 && y >= 0 && x < 160 && y < 160 && pixels[(y * 160 + x) * 4 + 3] > 115) {
            radii[i] = radius;
            break;
          }
        }
      }
    } catch { /* Cross-origin photos still support drawing and rotation. */ }
    return radii;
  }

  function bakedTexture(width, height, color, side) {
    const sheet = canvas(width, height);
    const brush = sheet.getContext('2d');
    const bitmap = brush.createImageData(width, height);
    const grain = new Float32Array(128 * 128);
    let seed = 2187;
    for (let n = 0; n < grain.length; n++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      grain[n] = seed / 4294967296;
    }
    function noise(x, y) {
      const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
      const k = (j & 127) * 128, l = ((j + 1) & 127) * 128;
      return (grain[k + (i & 127)] * (1 - u) + grain[k + ((i + 1) & 127)] * u) * (1 - v)
        + (grain[l + (i & 127)] * (1 - u) + grain[l + ((i + 1) & 127)] * u) * v;
    }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const u = 2 * x / width - 1, v = 2 * y / height - 1;
        const radial = Math.sqrt(u*u + v*v);
        const coarse = noise(x * .039, y * .039);
        const pores = noise(x * .38, y * .38);
        const fine = grain[(y & 127) * 128 + (x & 127)];
        const toast = side ? .10 + .12 * Math.abs(v) : .11 + .26 * Math.max(0, 1 - radial);
        const poreShadow = Math.max(0, .39 - pores) * .92;
        const light = 1.00 - toast + (coarse - .5) * .49 + (pores - .5) * .40
          + (fine - .5) * .20 - poreShadow;
        const off = 4 * (y * width + x);
        bitmap.data[off] = color[0] * light + 8;
        bitmap.data[off + 1] = color[1] * light;
        bitmap.data[off + 2] = color[2] * light * .94;
        bitmap.data[off + 3] = 255;
      }
    }
    brush.putImageData(bitmap, 0, 0);
    return sheet;
  }

  function bakeRim(radii, color) {
    const sheet = bakedTexture(896, 64, color, true);
    const brush = sheet.getContext('2d');
    const point = (n, inset) => {
      const a = n * tau / slices, r = radii[n % slices] * inset;
      return { x: (1 + r*Math.cos(a))*photo.naturalWidth/2, y: (1 + r*Math.sin(a))*photo.naturalHeight/2 };
    };
    // Follow the actual photographed crust around the rim. Each tapered face
    // draws a strip from this texture, including any visible chocolate or nuts.
    for (let n=0; n<slices; n++) {
      const a=point(n,.977), b=point(n+1,.977), c=point(n,.85);
      const tx=b.x-a.x, ty=b.y-a.y, rx=c.x-a.x, ry=c.y-a.y;
      const det=tx*ry-ty*rx;
      if (Math.abs(det)<.001) continue;
      const xx=8*ry/det, xy=-8*rx/det, yx=-64*ty/det, yy=64*tx/det;
      brush.save();
      brush.beginPath();
      brush.rect(n*8,0,8,64);
      brush.clip();
      brush.setTransform(xx,yx,xy,yy,n*8-xx*a.x-xy*a.y,-yx*a.x-yy*a.y);
      brush.globalAlpha = .79;
      brush.drawImage(photo,0,0);
      brush.restore();
    }
    const shadow=brush.createLinearGradient(0,0,0,64);
    shadow.addColorStop(0,'rgba(52,25,13,0)');
    shadow.addColorStop(.55,'rgba(52,25,13,.10)');
    shadow.addColorStop(1,'rgba(52,25,13,.38)');
    brush.fillStyle=shadow;
    brush.fillRect(0,0,sheet.width,sheet.height);
    return sheet;
  }

  function buildModel() {
    const flavor = Object.keys(outlines).find(key => product.image.endsWith('assets/' + key + '.webp'));
    const radii = outlineFor(flavor);
    const color = crustColors[flavor] || crustColors.classic;
    const aspect = photo.naturalWidth / photo.naturalHeight;
    // Rings trace a rounded bevel from the photographed face to the toasted base.
    const levels = [[1, .13], [1.01, .045], [.994, -.125], [.95, -.19]];
    const rings = levels.map(([scale, z], layer) => radii.map((r, i) => {
      const a = i * tau / slices;
      const roughness = (Math.sin(a * 11 + .6) * .007 + Math.cos(a * 17) * .005);
      return { x: r * Math.cos(a) * scale * aspect, y: r * Math.sin(a) * scale,
        z: z + (layer === 1 || layer === 2 ? roughness : 0) };
    }));
    return { aspect, rings, base: bakedTexture(260, 260, color, false), edge: bakeRim(radii, color) };
  }

  function path(points) {
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let n = 1; n < points.length; n++) context.lineTo(points[n].x, points[n].y);
    context.closePath();
  }

  function drawMesh() {
    const w = turn.clientWidth, h = turn.clientHeight;
    if (!w || !h || !photo.complete || !photo.naturalWidth) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(w * dpr), height = Math.round(h * dpr);
    if (surface.width !== width || surface.height !== height) {
      surface.width = width;
      surface.height = height;
    }
    model ||= buildModel();
    const { aspect, rings, edge } = model;
    const scale = Math.min(h / 2, w / (2 * aspect));
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    function project(point) {
      const x = point.x * cy + point.z * sy;
      const z = -point.x * sy + point.z * cy;
      return { x: w/2 + scale * x, y: h/2 + scale * (point.y * cp - z * sp), z: point.y * sp + z * cp };
    }
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, w, h);
    const projected = rings.map(ring => ring.map(project));
    const panels = [];
    for (let ring = 0; ring < rings.length - 1; ring++) {
      for (let n = 0; n < slices; n++) {
        const k = (n+1) % slices;
        const pts = [projected[ring][n], projected[ring][k], projected[ring+1][k], projected[ring+1][n]];
        const [a, b, , d] = pts;
        if ((b.x-a.x)*(d.y-a.y) - (b.y-a.y)*(d.x-a.x) >= 0) continue;
        panels.push({ pts, n, ring, depth: a.z + b.z + d.z + pts[2].z });
      }
    }
    panels.sort((a,b) => a.depth - b.depth);
    for (const { pts, n, ring } of panels) {
      const [a, b, , d] = pts;
      const start = n * 8;
      const row = [0, 15, 46, 64];
      const texHeight = row[ring+1] - row[ring];
      context.save();
      path(pts);
      // A subpixel stroke seals the boundaries between adjacent tapered strips.
      context.strokeStyle = 'rgba(104,65,40,.55)';
      context.lineWidth = .8;
      context.stroke();
      context.clip();
      context.transform((b.x-a.x)/8, (b.y-a.y)/8, (d.x-a.x)/texHeight, (d.y-a.y)/texHeight, a.x,a.y);
      context.drawImage(edge, start, row[ring], 8, texHeight, -1, -1, 11, texHeight+3);
      context.restore();
    }
    const front = cy * cp >= 0, img = front ? photo : model.base;
    const z = front ? .13 : -.19;
    const origin = project({x:-aspect,y:-1,z});
    const across = project({x:aspect,y:-1,z});
    const down = project({x:-aspect,y:1,z});
    context.save();
    if (!front) {
      path(projected[projected.length-1]);
      context.clip();
    }
    context.transform(across.x-origin.x,across.y-origin.y,down.x-origin.x,down.y-origin.y,origin.x,origin.y);
    context.drawImage(img,0,0,1,1);
    context.restore();
    surface.style.display = 'block';
    photo.style.opacity = '0';
  }

  function drawFallback() {
    if (!fallback) {
      fallback = Array.from({ length: 9 }, (_, i) => {
        const layer = document.createElement('img');
        layer.alt = '';
        layer.setAttribute('aria-hidden','true');
        layer.draggable = false;
        layer.style.filter = i === 0 ? 'brightness(.69) sepia(.4)' : 'brightness(.73)';
        turn.prepend(layer);
        return layer;
      });
    }
    const depth = Math.min(turn.clientWidth,turn.clientHeight) * .12;
    for (const [i,layer] of fallback.entries()) {
      if (layer.getAttribute('src') !== product.image) layer.setAttribute('src',product.image);
      layer.style.transform = 'translateZ(' + (-depth * (9-i)/9) + 'px)';
    }
    photo.style.opacity = '1';
    turn.style.transform = 'rotateX(' + (-pitch) + 'rad) rotateY(' + yaw + 'rad)';
  }

  function draw() {
    frame = 0;
    if (Math.abs(yaw % tau) < .0001 && Math.abs(pitch) < .0001) {
      photo.style.opacity = '1';
      surface.style.display = 'none';
      turn.style.transform = '';
      if (fallback) fallback.forEach(layer => layer.style.display = 'none');
      return;
    }
    if (context) {
      try { drawMesh(); return; }
      catch { context = null; surface.style.display = 'none'; }
    }
    drawFallback();
    if (fallback) fallback.forEach(layer => layer.style.display = '');
  }
  function requestDraw() { if (!frame) frame = requestAnimationFrame(draw); }
  function reset() { yaw = 0; pitch = 0; pointer = null; draw(); }
  function show(next) {
    if (!next || typeof next.image !== 'string') return;
    product = next;
    model = null;
    reset();
    photo.alt = 'Galleta ' + (next.name || '');
    if (photo.getAttribute('src') !== next.image) photo.setAttribute('src',next.image);
  }
  function warmModel() {
    if (!window.requestIdleCallback || !context || !photo.complete || !photo.naturalWidth) return;
    const expected = product;
    window.requestIdleCallback(() => {
      if (product !== expected || model || !photo.naturalWidth) return;
      try { model = buildModel(); } catch { /* Fall back on the first interaction. */ }
    });
  }
  photo.addEventListener('load', () => { model = null; warmModel(); requestDraw(); });
  space.addEventListener('pointerenter', warmModel);
  space.addEventListener('focus', warmModel);
  photo.addEventListener('error', () => {
    if (photo.getAttribute('src') !== 'assets/classic.webp') show({ image:'assets/classic.webp', name:'Choco Chunk' });
  });
  space.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || pointer) return;
    pointer = { id:e.pointerId, x:e.clientX, y:e.clientY, yaw, pitch, locked:e.pointerType !== 'touch' };
    if (pointer.locked) space.setPointerCapture(e.pointerId);
  });
  space.addEventListener('pointermove', e => {
    if (!pointer || pointer.id !== e.pointerId) return;
    const dx=e.clientX-pointer.x, dy=e.clientY-pointer.y;
    if (!pointer.locked) {
      if (Math.max(Math.abs(dx),Math.abs(dy)) < 6) return;
      if (Math.abs(dy) > Math.abs(dx)) { pointer=null; return; }
      pointer.locked=true;
      space.setPointerCapture(e.pointerId);
    }
    const speed = Math.PI * 1.7 / Math.max(140,space.clientWidth);
    yaw = (pointer.yaw + dx * speed) % tau;
    pitch = Math.max(-1.4,Math.min(1.4,pointer.pitch - dy * speed));
    requestDraw();
  });
  for (const event of ['pointerup','pointercancel','lostpointercapture','pointerleave']) {
    space.addEventListener(event,e => {
      if (pointer?.id === e.pointerId && (event !== 'pointerleave' || !pointer.locked)) pointer = null;
    });
  }
  space.addEventListener('keydown', e => {
    const step = Math.PI / 12;
    switch (e.key) {
      case 'ArrowLeft': yaw = (yaw-step) % tau; break;
      case 'ArrowRight': yaw = (yaw+step) % tau; break;
      case 'ArrowUp': pitch = Math.min(1.4,pitch+step); break;
      case 'ArrowDown': pitch = Math.max(-1.4,pitch-step); break;
      case 'Home': reset(); break;
      default: return;
    }
    e.preventDefault();
    requestDraw();
  });
  if ('ResizeObserver' in window) new ResizeObserver(requestDraw).observe(turn);
  window.MigaViewer = { show };
})();
