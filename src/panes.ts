import * as THREE from 'three'
import { canvas, rng } from './textures.ts'
import { START } from './quality.ts'
/** Sizes a window shape for the drawing below: width, height, how much of the roller shutter is down */
export function paneShape(w: number, h: number, drop: number) { const g = new THREE.PlaneGeometry(w, h).translate(0, h / 2, .014).toNonIndexed(), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([w, h, drop], i * 3); g.setAttribute('aBox', new THREE.BufferAttribute(a, 3)); return g }
const HASH = `float ph(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  /* never zero, and never on the wrong side of it: looking dead straight in made dark dashes */
  vec2 nz(vec2 d) { return mix(min(d, vec2(-1e-4)), max(d, vec2(1e-4)), step(0., d)); }
  /* a box seen from its open side: colour of what the look meets. p on the opening, d per metre inwards, low and high corner, depth */
  vec4 room(vec2 p, vec2 d, vec2 lo, vec2 hi, float deep, float s) { vec2 t = (mix(lo, hi, step(0., d)) - p) / nz(d); float k = min(min(t.x, t.y), deep); vec2 q = p + d * k; vec3 wall = mix(vec3(.62, .52, .38), vec3(.5, .55, .56), ph(s + 5.)); if (k == t.y && k < deep) wall = d.y > 0. ? vec3(.8) : vec3(.3, .19, .11); else if (k >= deep) { vec2 c = (q - lo) / (hi - lo); float f = ph(s + 9.); if (c.x > f * .6 && c.x < f * .6 + .3 && c.y < .72) wall = vec3(.2, .12, .07); if (abs(c.x - f * .6 - .55) < .09 && abs(c.y - .62) < .1) wall = vec3(.25 + .4 * f, .3, .5 - .3 * f); } return vec4(wall, k); }`
const LOOK = `
  vec3 wN = vec3(0., 0., 1.), wE = vec3(0.); float wR = .85, wS = 0.;`
/** Windows with real depth, drawn on one flat piece: the reveal, a roller shutter, the sash, curtains and a room behind. Every window is a little different, and always the same in the same place. */
export function windows(m: THREE.MeshStandardMaterial) {
  const poor = START.tier === 'min'
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aBox; varying vec3 vBox, vWin, vEye; varying float vSeed;').replace('#include <project_vertex>', `#include <project_vertex>
      vBox = aBox; vWin = position; { mat4 W = modelMatrix;
      #ifdef USE_INSTANCING
        W = W * instanceMatrix;
      #endif
      vEye = transpose(mat3(W)) * (cameraPosition - W[3].xyz); vec3 c = floor(mod(W[3].xyz + .1, 440.) * 4.); vSeed = fract(c.x * .1031 + c.y * .37 + c.z * .0973) * 97.; }`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vBox, vWin, vEye; varying float vSeed; ${HASH}`).replace('#include <color_fragment>', `vec3 tint = vec3(1.);
      #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
        tint = vColor.rgb;
      #endif
      ${LOOK} { vec3 D = vWin - vEye; D /= max(.03, -D.z); vec2 B = vBox.xy, e = vWin.xy; float z = vSeed, line = B.y * (1. - vBox.z), H = B.x * .5; vec3 c;
      ${poor ? `if (e.y > line) c = tint * .8; else { c = min(H - abs(e.x), min(e.y, abs(e.x))) < .05 ? vec3(.75, .72, .66) : vec3(.06, .08, .09); wR = .2; if (c.x < .1 && ph(z) < .4) wE = vec3(1., .57, .24) * .5; }` : `
      vec2 s = e + D.xy * .07, g = e + D.xy * .17; float fw = fwidth(e.x) + fwidth(e.y);
      bool inS = abs(s.x) < H && s.y > 0. && s.y < B.y, inG = abs(g.x) < H && g.y > 0. && g.y < B.y;
      if (vBox.z > 0. && inS && s.y > line) { float f = fract(s.y / .052), k = clamp(fw / .03, 0., 1.); c = tint * mix(f > .8 ? .4 : .78 + .3 * f, .8, k); if (s.y < line + .06) c = tint * 1.05; wN = normalize(vec3(0., mix((.5 - f) * .5, 0., k), 1.)); wR = .7; }
      else if (!inG) { vec2 t = (vec2(sign(D.x) * H, D.y > 0. ? B.y : 0.) - e) / nz(D.xy); bool side = t.x < t.y; float k = clamp(min(t.x, t.y) / .17, 0., 1.); wN = side ? vec3(-sign(D.x), 0., 0.) : vec3(0., -sign(D.y), 0.); c = (!side && D.y < 0. ? vec3(.82, .8, .76) : vec3(.68, .61, .51)) * (1. - .45 * k); }
      else { float edge = min(min(H - abs(g.x), abs(g.x) + .012), min(g.y, B.y - g.y)), bar = 1. - smoothstep(.055, .058 + fw, edge); vec3 wood = ph(z + 1.) < .62 ? vec3(.8, .78, .73) : ph(z + 2.) < .6 ? vec3(.26, .14, .07) : vec3(.12, .2, .15);
        vec2 q = g + D.xy * .1; float k = ph(z + 3.), u = abs(q.x) / H, fold = .72 + .28 * sin(q.x * 62. + sin(q.x * 11. + z) * 3.); vec3 cloth = mix(vec3(.72, .7, .64), vec3(.6, .5, .38), ph(z + 4.)); bool on = ph(z) < .5; float drape = k < .34 ? .82 : k < .78 ? smoothstep(-.02, .02, u - .35 - .5 * ph(z + 6.)) * .95 : 0.;
        vec4 r = room(g, D.xy, vec2(-1.7 + ph(z + 7.), min(-.1, B.y - 2.45)), vec2(1.7 - ph(z + 8.), B.y + .4), 3.2, z); vec3 in_ = r.rgb * (.05 + .16 * exp(-r.w)); vec3 c1 = mix(in_, cloth * fold * .5, drape); if (vBox.z > 0.) c1 *= .55 + .45 * smoothstep(0., .5, line - g.y);
        c = mix(c1, wood * (.75 + .25 * smoothstep(0., .03, edge)), bar); wR = mix(.05, .6, bar); wS = 1. - bar; wN = normalize(vec3((ph(z + 10. + step(0., g.x)) - .5) * .035, (ph(z + 12. + step(0., g.x)) - .5) * .03, 1.));
        if (on) wE = mix(r.rgb * .75 * exp(-r.w * .12), cloth * fold * .5, drape) * vec3(1., .66, .34) * (1. - bar); }`} diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = wR;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ vec3 up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); normal = normalize(normalize(cross(up, normal)) * wN.x + up * wN.y + normal * wN.z); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= wE;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = max(material.specularColor, vec3(.2 * wS)); material.specularColorBlended = max(material.specularColorBlended, vec3(.2 * wS));') }
  m.customProgramCacheKey = () => 'windows' + poor; return m
}
/** Shop windows: a lit room with shelves full of things behind the glass */
export function shopfront(m: THREE.MeshStandardMaterial) {
  if (START.tier === 'min') return m
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vOut; varying float vUp, vKind;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xyz; vOut = normal; vUp = uv.y * 2.4; vKind = uv.x;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt, vOut; varying float vUp, vKind; ${HASH}`).replace('#include <color_fragment>', `${LOOK} if (abs(vOut.y) < .5) { vec3 o = normalize(vOut), T = vec3(o.z, 0., -o.x), V = vAt - cameraPosition; float a = dot(mod(vAt, 440.), T), dn = max(.03, -dot(V, o)); vec2 d = vec2(dot(V, T), V.y) / dn, p = vec2(a, vUp); vec2 t; t.y = ((d.y > 0. ? 2.7 : -.1) - p.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y); float k = min(t.y, 3.); vec2 q = p + d * k; vec3 c; float id = floor(vKind / 2. + .01), kind = mod(id, 4.), sd = floor(id / 4.);
      if (k < 3.) { c = d.y > 0. ? vec3(.7) : vec3(.42, .36, .3) * (mod(floor(q.x * 2.) + floor(k * 2.), 2.) < .5 ? .8 : 1.); if (d.y > 0. && abs(fract(k) - .5) < .12) wE = vec3(1.6); }
      else { float row = floor(q.y / .42), col = floor(q.x / .17 + ph(row + sd) * 3.), h = ph(row * 7.3 + col * 1.7 + sd), y = fract(q.y / .42), gr = ph(h * 47.); vec3 things = mix(vec3(.25 + .45 * gr), vec3(ph(h * 91.), ph(h * 31.), ph(h * 23.)) * .7, .4);
        if (kind < .5) { c = q.y < 1.1 ? mix(vec3(.3, .17, .09), vec3(.38, .24, .13), step(.5, fract(q.x * 1.4))) : q.y < 1.16 ? vec3(.75) : fract((q.y - 1.16) / .5) < .06 ? vec3(.42, .28, .16) : fract((q.y - 1.16) / .5) < .3 + .4 * h && q.y < 2.3 && abs(fract(q.x / .17) - .5) < .3 ? things * .9 : vec3(.33, .25, .18); }
        else if (kind < 1.5) c = y < .08 ? vec3(.5, .45, .4) : y < .35 + h * .5 && h > .12 && q.y < 2.2 ? things : vec3(.2, .18, .16);
        else if (kind < 2.5) { float n = floor(q.x / 1.5), f = fract(q.x / 1.5); c = q.y < .75 && ph(n + sd) < .6 ? vec3(.5, .4, .3) : f > .25 && f < .75 && q.y > 1.1 && q.y < 1.9 ? mix(vec3(.3, .4, .5), vec3(.7, .6, .45), ph(n * 3. + sd)) : vec3(.7, .69, .66); }
        else { float n = floor(q.x / .09), f = ph(n + sd); c = q.y > 1.62 && q.y < 1.66 ? vec3(.6) : q.y < 1.6 && q.y > .5 + .5 * ph(floor(n / 7.) + sd) ? mix(vec3(.1 + .6 * f), vec3(f, .3, ph(n * 3.)) * .7, .3) * (.7 + .3 * sin(q.x * 70.)) : vec3(.62, .58, .52); } }
      /* right behind the glass: tables, a low display or nothing */ vec2 n = p + d * .5; if (kind > .5 && kind < 1.5 && n.y < .7) { float h = ph(floor(n.x / .3) * 3.1 + sd); c = n.y < .4 ? vec3(.55, .5, .44) : n.y < .46 + h * .24 ? vec3(.2 + .5 * h, .2 + .4 * ph(h * 37.), .2 + .4 * ph(h * 71.)) : c; }
      if (kind < .5) { float x = fract(n.x / 1.3) - .5; if (n.y < .72 && n.y > .68 && abs(x) < .3 || n.y < .7 && abs(x) < .025) c = vec3(.12); }
      c *= .92 + .08 * sin(a * 1.7); if (k >= 3.) c *= .55 + .45 * smoothstep(-.2, 2.2, q.y);
      wE = max(wE, c); diffuseColor.rgb = c * .22; wR = .05; wS = 1.; }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = wR;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= wE;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = max(material.specularColor, vec3(.09 * wS)); material.specularColorBlended = max(material.specularColorBlended, vec3(.09 * wS));') }
  m.customProgramCacheKey = () => 'shopfront'; return m
}
/** Walls that have stood in the rain: streaks running down, faded and repaired patches, and stone courses on the ground floor (marked by u over 300) */
export function aged(m: THREE.MeshStandardMaterial, metres: number, k = 1) {
  if (START.tier === 'min') return m; const was = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey()
  m.onBeforeCompile = (s, r) => { was(s, r); s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    { vec2 w = vMapUv * ${metres.toFixed(3)}; float a = bn(vec2(w.x * 5.5, w.y * .22)), b = bn(w * .33 + 7.), f = bn(w * .21 + 31.), n = bn(w * 2.3); diffuseColor.rgb *= 1. - ${(.3 * k).toFixed(2)} * smoothstep(.55, .95, a) * smoothstep(.3, .8, b); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.16 + .02, smoothstep(.6, .64, f + n * .08) * ${(.55 * k).toFixed(2)}); diffuseColor.rgb *= .93 + .14 * b;
      if (w.x > 300.) { float y = w.y / .46, row = floor(y), x = w.x / 1.15 + mod(row, 2.) * .5, fy = fwidth(y), fx = fwidth(x), j = min(1., max(1. - smoothstep(.02, .035 + fy, abs(fract(y) - .5) * -1. + .5), 1. - smoothstep(.01, .016 + fx, .5 - abs(fract(x) - .5)))); diffuseColor.rgb *= (1. - .5 * j * (1. - clamp(fy * 1.5, 0., .8))) * (.93 + .14 * bn(vec2(floor(x) * 3.7, row * 5.1))); } }`) }
  m.customProgramCacheKey = () => 'aged' + metres + k + key; return m
}
/** Sprayed scribbles, as on so many walls and shutters of Rome. No words, only strokes. */
export const scribbles = () => canvas(1024, 512, g => { const q = rng(23), C = ['#15171a', '#22408f', '#8c1f2b', '#d9dbd8', '#1f5b4a', '#4a2a6a', '#15171a', '#22252b']; g.lineCap = g.lineJoin = 'round'; for (let c = 0; c < 8; c++) { const X = c % 4 * 256, Y = (c >> 2) * 256; g.save(); g.beginPath(); g.rect(X + 4, Y + 4, 248, 248); g.clip(); g.strokeStyle = C[c]; g.shadowColor = C[c]; g.shadowBlur = 5; g.globalAlpha = .78; const n = 3 + c % 3, w = 190 / n; for (let i = 0; i < n; i++) { g.lineWidth = 9 + q() * 5; const h = 70 + q() * 45, flip = q() < .5; g.save(); g.translate(X + 34 + (i + .5) * w, Y + 78 + q() * 26 + h / 2); g.rotate((q() - .5) * .5); g.scale(flip ? -1 : 1, q() < .35 ? -1 : 1); const x = -w / 2, y = -h / 2; g.beginPath(); g.moveTo(x, y + h); g.bezierCurveTo(x - 14, y + h * .3, x + w * .5, y - 40, x + w * .7, y + h * .25); g.bezierCurveTo(x + w * .8, y + h * .8, x - w * .3, y + h * .5, x + w * (.4 + q() * .4), y + h * (.5 + q() * .2)); g.quadraticCurveTo(x + w * 1.2, y + h * 1.1, x + w * (.7 + q() * .5), y + h * (.9 + q() * .3)); g.stroke(); g.restore() } g.lineWidth = 5; g.beginPath(); g.moveTo(X + 24, Y + 212); g.quadraticCurveTo(X + 130, Y + 190 + q() * 30, X + 236, Y + 200); g.stroke(); for (let i = 0; i < 3; i++) { const x = X + 50 + q() * 150; g.lineWidth = 2; g.beginPath(); g.moveTo(x, Y + 150); g.lineTo(x, Y + 185 + q() * 40); g.stroke() } g.restore() } }, true)
/** A front door of two leaves with panels and brass, dark glass with bars above. Light wood: every house has its own colour. */
export const gate = () => canvas(256, 384, g => { const q = rng(8); g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, 256, 384); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(0,0,0,${q() * .09})`; g.fillRect(q() * 256, 66, 1 + q() * 2, 318) } g.fillStyle = '#0b0e10'; g.fillRect(6, 6, 244, 54); g.fillStyle = '#777'; for (let i = 1; i < 8; i++) g.fillRect(4 + i * 31, 6, 3, 54); g.fillStyle = '#4a4a4a'; g.fillRect(0, 60, 256, 6); g.fillRect(125, 66, 6, 318); for (const x of [16, 144]) for (const [y, h] of [[82, 88], [186, 88], [290, 78]]) { g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x, y, 96, h); g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(x + 4, y + 5, 92, h - 5); g.fillStyle = '#bdbdbd'; g.fillRect(x + 5, y + 6, 87, h - 11); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + 16, y + 17, 65, h - 33); g.fillStyle = '#d6d6d6'; g.fillRect(x + 18, y + 20, 61, h - 38) } g.fillStyle = '#fff2b0'; for (const x of [112, 144]) { g.beginPath(); g.arc(x, 236, 6, 0, 7); g.fill() } const d = g.createLinearGradient(0, 330, 0, 384); d.addColorStop(0, 'rgba(0,0,0,0)'); d.addColorStop(1, 'rgba(0,0,0,.4)'); g.fillStyle = d; g.fillRect(0, 330, 256, 54) }, true)
/** Each copy of a decal takes another picture of the sheet */
export function pick(m: THREE.MeshStandardMaterial, nx: number, ny: number) { m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
  #ifdef USE_INSTANCING
    { vec3 c = floor(mod(instanceMatrix[3].xyz + .1, 440.) * 4.); float h = floor(fract(sin(dot(c, vec3(12.98, 78.23, 37.7)) * .1) * 4375.85) * ${(nx * ny).toFixed(1)}); vMapUv = (vMapUv + vec2(mod(h, ${nx.toFixed(1)}), floor(h / ${nx.toFixed(1)}))) / vec2(${nx.toFixed(1)}, ${ny.toFixed(1)}); }
  #endif`) }; m.customProgramCacheKey = () => 'pick' + nx + ny; return m }
