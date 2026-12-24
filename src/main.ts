import * as THREE from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { net, makeSturdy, unpacked } from './net.ts'
import { Showcase } from './showcase.ts'
import { MenuPad } from './menupad.ts'
import { App } from './app.ts'
import { People } from './people.ts'
import { World, YARD } from './world.ts'
import { Post } from './post.ts'
import { Phone } from './phone.ts'
import { Car } from './physics.ts'
import { Cabin, EYE, GATE, type Hit } from './cabin.ts'
import { SPEC, CARDS, CAR_IDS, use, type CarId } from './garage.ts'
import { Input, SETUP } from './input.ts'
import { Assist, SelfCancel, type Level } from './assist.ts'
import { Tour } from './tutorial.ts'
import { Guide, BUTTONS, NAMES } from './guide.ts'
import { Sound } from './audio.ts'
import { Traffic } from './traffic.ts'
import { Music } from './music.ts'
import { Voice } from './voice.ts'
import { Play } from './play.ts'
import { Licence, LAW, type LawId, type Offence } from './law.ts'
import { Police } from './police.ts'
import { Instructor, type Report } from './instructor.ts'
import { Coach, LESSONS, type Lesson } from './coach.ts'
import { PLACES } from './places.ts'
import { Reports, form } from './reports.ts'
import { Atlas, type Hit as Spot } from './atlas.ts'
import { Maps, MapView, far, mins, type Go } from './maps.ts'
import { Watch, type Review } from './review.ts'
import { Route } from './route.ts'
import { O } from './terrain.ts'
import { plain } from './plain.ts'
import { LEVELS, SCALES, START, Tuner, guess, lower, software, type Gfx, type Tier } from './quality.ts'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const saved = (() => { try { return JSON.parse(localStorage.getItem('panda') || '{}') } catch { return {} } })()
type PadSize = 'big' | 'small' | 'off'
const opt: { car: CarId; place: string; level: Level; pad: PadSize; padScale: number; nav: boolean; glance: boolean; learned: Partial<Record<Level, boolean>>; sens: number; look: number; invert: boolean; night: number; rain: number; traffic: number; seat: number; fov: number; vol: number; feet: boolean; talk: boolean; plays: boolean; shake: number; gfx: Gfx; /** what the game found out about this computer */ found?: [Tier, number, string]; home?: { x: number; z: number; yaw: number } } = { car: 'panda', place: 'rebibbia', pad: saved.guide === false ? 'off' : 'big', padScale: 1, nav: true, glance: true, learned: {}, sens: 1, look: 1, invert: false, night: 0, rain: 0, traffic: 12, seat: 0, fov: 66, vol: .7, feet: true, talk: true, plays: true, shake: 1, gfx: 'auto', ...saved, level: 'real' /* the only level: you do everything, like in the real car */ }
if (!CAR_IDS.includes(opt.car)) opt.car = 'panda'; use(opt.car)
const save = () => { try { localStorage.setItem('panda', JSON.stringify(opt)) } catch { /* private window */ } }

const renderer = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('c'), antialias: false, powerPreference: 'high-performance' }); renderer.debug.checkShaderErrors = import.meta.env.DEV
// ---- how much to draw: the light level is for office laptops and old PCs
const GPU = (() => { const g = renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)) })(), found = opt.found?.[2] === GPU ? opt.found : undefined /* the browser may use another card today */, tuner = new Tuner(opt.gfx !== 'auto' ? opt.gfx : lower(guess(GPU, navigator.hardwareConcurrency), found?.[0] || 'high'), opt.gfx === 'auto' ? found?.[1] || 0 : 0)
let fresh = 9 /* pictures still to paint while the game stands still */
$('slowGpu').hidden = !software(GPU); $('slowOk').onclick = () => { $('slowGpu').hidden = true }
START.tier = tuner.tier; const MIN = START.tier === 'min'; if (MIN) plain(); tuner.done = opt.gfx !== 'auto'; const Q = () => LEVELS[tuner.tier], most = renderer.capabilities.getMaxAnisotropy(); if (START.tier !== 'high') renderer.capabilities.getMaxAnisotropy = () => Math.min(most, MIN ? 1 : START.tier === 'low' ? 2 : 4)
renderer.toneMapping = THREE.AgXToneMapping; renderer.shadowMap.enabled = !MIN; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(opt.fov, 1, .03, 2500); cam.layers.enable(1)
const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; Object.assign(sun.shadow.camera, { near: 1, far: 260 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; scene.add(sun, sun.target); const sky = new THREE.HemisphereLight(); if (MIN) scene.add(sky)
const skies: Record<string, THREE.DataTexture> = {}, sunDir = new THREE.Vector3(.4, .74, .55).normalize()
/** Real photographed skies. The sun lamp is pointed at the brightest spot in the picture. */
async function loadSkies() { const l = new HDRLoader(); await Promise.all(['sky', 'overcast'].map(async n => { const r = await fetch(`./tex/${n === 'sky' && START.tier !== 'high' ? 'sky_s' : n}.hdr`); if (!r.ok) throw new Error(`${n} ${r.status}`); const u = URL.createObjectURL(new Blob([await unpacked(r)])), t = await l.loadAsync(u); URL.revokeObjectURL(u); t.mapping = THREE.EquirectangularReflectionMapping; skies[n] = t })); const { data, width: W, height: H } = skies.sky.image as { data: Uint16Array; width: number; height: number }; let b = -1, at = 0; for (let i = 0; i < W * H * 4; i += 4) { const v = THREE.DataUtils.fromHalfFloat(data[i]) + THREE.DataUtils.fromHalfFloat(data[i + 1]); if (v > b) { b = v; at = i / 4 } } const u = (at % W + .5) / W, v = 1 - (Math.floor(at / W) + .5) / H, up = skies.sky.flipY ? v : v, th = (u - .5) * Math.PI * 2, el = (up - .5) * Math.PI; const want = Math.atan2(.62, -.55); sunDir.set(Math.cos(el) * Math.cos(want), Math.abs(Math.sin(el)), Math.cos(el) * Math.sin(want)); skyTurn = want - th }
let skyTurn = 0
const pm = new THREE.PMREMGenerator(renderer)

const music = new Music(), voice = new Voice(), licence = new Licence(); let police: Police, teacher: Instructor
const world = new World(), sound = new Sound(), input = new Input(opt)
const car = new Car({ height: world.height, grip: world.grip }, world.contacts)
let noteT = 0; const say = (t: string, bad = false) => { const n = $('note'); n.textContent = t; n.className = 'on' + (bad ? ' bad' : ''); noteT = 3 + t.length * .045; sound.play(bad ? 'bad' : 'good') }
voice.onBlocked = b => { $('mute').hidden = !b }; voice.onSay = t => { if (tour.active) return; const n = $('sub'); n.textContent = t; n.className = 'on'; subT = 2 + t.length * .07 }; let subT = 0
const cabin = new Cabin(car, { sound: (n, v) => sound.play(n, v), message: t => say(t, true), media: d => { d ? music.skip(d) : music.swap() }, grind: () => { sound.play('grind'); input.rumble(.8, .3, 220); coach.stats.grinds++; watch.grinds++; coach.stats.faults++; teacher?.active && teacher.small('Marce grattate'); say('Frizione! Premila a fondo prima di muovere la leva.', true) } })
const coach = new Coach(car, cabin, world, (t, bad) => { say(t, bad); if (!teacher?.active && lesson !== 'pad') voice.say(aloud(t), 2) }, () => !!input.pad, () => opt.level); const assist = new Assist(car, g => cabin.shiftTo(g)), cancel = new SelfCancel(), guide = new Guide($('padPic')), tour = new Tour(car, cabin, input, assist), bigPad = new Guide($('tourPad')); coach.reversing = () => opt.level === 'easy' ? assist.back : car.gear < 0
function offence(id: LawId | 'pavement') {
  play.add('fine', { id, street: street() }); if (going && id !== 'pavement') watch.offence(id, here(), police.street); else if (going) watch.pavement(here(), police.street)
  coach.stats.faults++; if (id === 'pavement') { say('Sei sul marciapiede.', true); teacher.offence(id); return }
  const o: Offence = licence.book(id, police.t, police.street); say(`${o.name}. ${o.pts ? `−${o.pts} ${o.pts === 1 ? 'punto' : 'punti'}` : 'Nessun punto perso'}${o.eur ? `, multa da ${o.eur} €` : ''} (${o.art})`, true); teacher.offence(id)
}
const rig = new THREE.Group(); rig.rotation.order = 'YXZ'; rig.add(cabin.group); scene.add(rig)
const beams = [-.55, .55].map(x => { const l = new THREE.SpotLight(0xfff0d6, 0, 90, .62, .75, 1.7); l.position.set(x, .72, -1.75); l.target.position.set(x * 1.6, -.4, -16); rig.add(l, l.target); return l })
const tails = new THREE.SpotLight(0xff2010, 0, 9, 1.1, .8, 1.6); tails.position.set(0, .8, 1.98); tails.target.position.set(0, -.3, 6); rig.add(tails, tails.target)
const dashGlow = new THREE.PointLight(0xffd2a0, 0, 1.1, 1.5); dashGlow.position.set(-.36, 1.02, -.18); rig.add(dashGlow)
let traffic: Traffic, people: People, paused = true, ready = false, lesson: Lesson = 'street'

function atmosphere() {
  const n = !!opt.night, r = !!opt.rain, flat = new THREE.Color(n ? 0x0a0f1a : 0x9aa4ab), t = skies[r ? 'overcast' : 'sky']; scene.background = n ? flat : t || flat; scene.backgroundIntensity = r ? .8 : 1.05; scene.fog = new THREE.Fog(n ? 0x0a0f1a : r ? 0x9ea6ab : 0xb9c6d2, ...((v: number, a: number, b: number): [number, number] => v < 1000 ? [Math.min(a, v * .3), Math.min(b, v * .97)] : [a, b])(Q().view, r ? 30 : 140, r ? 460 : 1500)); for (const l of [...beams, tails, dashGlow, cabin.ambient]) l.visible = n /* a lamp that is off still costs work on every pixel */
  if (MIN) { scene.environment = null; sky.color.set(n ? 0x3a4a70 : r ? 0xdfe6ea : 0xcfe0f2); sky.groundColor.set(n ? 0x1a1c24 : r ? 0x8a8d8f : 0x9a948a); sky.intensity = n ? 3.5 : r ? 2.6 : 2.4 } else if (n || !t) { const es = new THREE.Scene(); es.background = flat; es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 8, 0, 7, 0, 1.4), new THREE.MeshBasicMaterial({ color: n ? 0x1a2234 : 0xd5dbdf, side: THREE.BackSide })), new THREE.Mesh(new THREE.CircleGeometry(200, 24).rotateX(-Math.PI / 2).translate(0, -4, 0), new THREE.MeshBasicMaterial({ color: 0x11100e }))); scene.environment = pm.fromScene(es, 0, .1, 600).texture } else scene.environment = pm.fromEquirectangular(t).texture
  scene.backgroundRotation.set(0, -skyTurn, 0); scene.environmentRotation.set(0, -skyTurn, 0); scene.environmentIntensity = n ? 2.4 : r ? 1 : .72; sun.color.set(n ? 0x9db4e0 : r ? 0xdfe6ea : 0xfff1dc); sun.intensity = n ? .3 : r ? .5 : 6.6; renderer.toneMappingExposure = n ? 1.15 : r ? 1.1 : 1.12; world.setNight(opt.night); world.setWet(opt.rain); people_()
}
// falling rain around the car
const rain = (() => { const n = 5000, p = new Float32Array(n * 6), g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { const x = (Math.random() - .5) * 44, y = Math.random() * 14, z = (Math.random() - .5) * 44; p.set([x, y, z, x + .02, y + .42, z], i * 6) } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xcfd8de, transparent: true, opacity: .32 })); m.frustumCulled = false; m.visible = false; scene.add(m); return m })()

// ---- looking around and pressing things
const look = { yaw: 0, pitch: 0, sx: 0, sy: 0, help: 0, glance: 0, side: 0 }, ray = new THREE.Raycaster(), mouse = { x: 0, y: 0, in: false }; ray.far = 2.4
let hot: Hit | null = null, held: Hit | null = null, dragLook = false; const glow = new Map<THREE.Material, THREE.Color>()
const phoneHit: Hit = { id: 'phone', label: () => 'Apri la mappa (M)', up: () => void maps(), meshes: [] }
function pick() { ray.setFromCamera(new THREE.Vector2(mouse.x / innerWidth * 2 - 1, 1 - mouse.y / innerHeight * 2), cam); const l = ray.intersectObjects([...cabin.hits.flatMap(h => h.meshes), ...phoneHit.meshes], false); let q: Hit | null = null; for (const h of l) if (h.object.visible) { if (h.object.name === 'screen') return phoneHit; q = h.object.userData.hit; break } return q }
function setHot(h: Hit | null) { if (h !== hot) { for (const [m, c] of glow) (m as THREE.MeshStandardMaterial).emissive.copy(c); glow.clear(); for (const o of hot?.meshes || []) if (o.userData.base) { o.material = o.userData.base; o.userData.base = null } hot = h; for (const o of h?.meshes || []) { const m = o.material as THREE.MeshStandardMaterial; if (!m.isMeshStandardMaterial) continue; o.userData.base = m; const c = m.clone(); c.emissive.set(0x3d7fd6); c.emissiveIntensity = .55; o.material = c } } const t = $('tip'); t.hidden = !hot; if (hot) { t.textContent = hot.label(); t.style.left = Math.min(mouse.x + 18, innerWidth - t.offsetWidth - 8) + 'px'; t.style.top = Math.min(mouse.y + 20, innerHeight - 40) + 'px' } $('c').style.cursor = held?.drag || dragLook ? 'grabbing' : hot ? 'pointer' : 'grab' }
const cv = $('c')
cv.addEventListener('pointerdown', e => { if (paused) return; sound.begin(); mouse.x = e.clientX; mouse.y = e.clientY; cv.setPointerCapture(e.pointerId); held = pick(); if (held) held.down?.(); else dragLook = true })
cv.addEventListener('pointermove', e => { const dx = e.clientX - mouse.x, dy = e.clientY - mouse.y; mouse.x = e.clientX; mouse.y = e.clientY; mouse.in = true; if (held) held.drag?.(dx, dy); else if (dragLook) { look.yaw = THREE.MathUtils.clamp(look.yaw + dx * .0045, -2.7, 2.7); look.pitch = THREE.MathUtils.clamp(look.pitch + dy * .004, -1.1, .8) } })
const release = () => { held?.up?.(); held = null; dragLook = false }; cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release); cv.addEventListener('pointerleave', () => { mouse.in = false })
cv.addEventListener('wheel', e => { e.preventDefault(); if (!paused) hot?.wheel?.(Math.sign(e.deltaY)) }, { passive: false }); cv.addEventListener('dblclick', () => { if (!hot) look.yaw = look.pitch = 0 }); cv.addEventListener('contextmenu', e => e.preventDefault())

const order = [-1, 0, 1, 2, 3, 4, 5, 6]
/** Gears asked by button: in Medium the car presses the clutch first, in Easy it chooses by itself. */
const gear = (g: number) => { if (g > SPEC.top) return say(`Quest’auto ha ${SPEC.top} marce.`); if (opt.level === 'real') cabin.shiftTo(g); else if (opt.level === 'medium') { if (g === -1 && car.speed > 1) return say('Fermati prima di mettere la retromarcia.', true); assist.ask(g) } }, cur = () => opt.level === 'medium' ? assist.next : car.gear
const signal = (d: -1 | 1) => { const s = cabin.sw, on = s.signal !== d; cabin.signal(on ? d : 0); if (on && opt.glance && opt.level !== 'real') { look.side = d; look.glance = 1.3 } }
input.onGear = g => { if (!paused) gear(g) }
input.onAction = a => { if (!paused) tour.act(a); if (a === 'menu') { if (panel) return leave(); if (!$('report').hidden || !$('trip').hidden) return; if (ready) paused ? started && resume() : pause(); return } if (paused) return; if (a === 'map') return void maps(); const s = cabin.sw
  if (a === 'handbrake') cabin.toggleHandbrake(); if (a === 'belt') cabin.toggleBelt(); if (a === 'gearUp') gear(order[Math.min(SPEC.top + 1, order.indexOf(cur()) + 1)]); if (a === 'gearDown') gear(Math.abs(car.speed) < .5 && cur() > 1 ? 1 : order[Math.max(0, order.indexOf(cur()) - 1)]); if (a === 'neutral') gear(0); if (a === 'hazard') { s.hazard = !s.hazard; sound.play('click') } if (a === 'guide') padSize(opt.pad === 'big' ? 'small' : opt.pad === 'small' ? 'off' : 'big'); if (a === 'radio') { s.radio = !s.radio; sound.play('click'); if (s.radio && !s.key) say('La radio suona quando la chiave è girata.') } if (a === 'station') { s.radio = true; music.skip(1) } if (a === 'flip' && opt.level === 'easy') { if (Math.abs(car.speed) > .6) say('Prima fermati, poi cambia direzione.', true); else { assist.back = !assist.back; say(assist.back ? 'Retromarcia. Guarda dietro.' : 'Avanti.') } }; if (a === 'left') signal(-1); if (a === 'right') signal(1); if (a === 'lights') cabin.nextLights(); if (a === 'wipers') { s.wipers = (s.wipers + 1) % 4 as 0; sound.play('click') } if (a === 'recentre') look.yaw = look.pitch = 0 }

// ---- the anonymous log of play
const os = /iPhone|iPad|Android/.test(navigator.userAgent) ? 'phone' : /Mac/.test(navigator.userAgent) ? 'mac' : /Windows/.test(navigator.userAgent) ? 'windows' : 'other'
const play = new Play(async (body, last) => { if (!import.meta.env.PROD) return 204; if (last) { navigator.sendBeacon('./api/log', body); return 204 } return (await fetch('./api/log', { method: 'POST', body, keepalive: true })).status }, () => performance.now(), { v: __BUILT__, os, pad: false })
play.on = opt.plays && !(navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl
/** The street the car is on; never when the player starts from a place of their own, which may be their home */
const street = () => opt.home || going || car.x > 1000 ? '' : world.nearest(car.x, car.z).road?.name || ''
addEventListener('error', e => play.error(`${e.message} ${e.error?.stack?.split('\n')[1]?.trim() || ''}`)); addEventListener('unhandledrejection', e => play.error(String(e.reason?.stack || e.reason).split('\n').slice(0, 2).join(' ')))
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { play.add('hide', { lesson: started ? lesson : '', task: started && !paused ? spoken || '' : '' }); void play.flush(true) } }); addEventListener('pagehide', () => { play.end('closed'); void play.flush(true) })

// ---- menu
let started = false, moving = false
/** Where drives start now, in metres of the whole city */
const home = () => { const [x, z, yaw] = place().at; return from || opt.home || { x, z, yaw } }, place = () => PLACES.find(p => p.id === opt.place) || PLACES[0]
/** Makes sure the streets around a place are loaded, then goes on */
async function travel(then: () => void) {
  const h = home(); if (world.holds(h.x, h.z)) return then(); if (moving) return; moving = true; const t = $('going'); t.hidden = false; t.textContent = opt.home ? 'Carico le strade…' : `Vado a ${place().name}…`
  for (;;) try { await world.go(...World.around(h.x, h.z)); break } catch { t.textContent = 'La connessione si è interrotta. Riprovo…'; await new Promise(r => setTimeout(r, 3000)) }
  moving = false; fresh = 12; t.hidden = true; then() }
/** The film behind the menu shows the district you chose */
function scene0() { const h = home(); show.go(opt.home || opt.place !== PLACES[0].id ? [h.x - O.x, h.z - O.z, h.yaw] : null) }
function setPlace(id: string) { going = null; from = null; play.end('left'); opt.place = id; delete opt.home; save(); if (started) { runs++; started = false; tour.end(); teacher.end(); voice.reset(); for (const m of Object.values(world.markers)) m.visible = false } garage(); table(); $('resume').hidden = true; void travel(scene0) }
function pause(talk = false) { paused = true; if (!talk) voice.hold(true); release(); setHot(null); $('menu').hidden = false; fresh = Math.max(fresh, 2); $('resume').hidden = !started; $('quit').hidden = !started || !going || !teacher.active; table(); if (document.body.classList.contains('bypad')) (started ? $('resume') : document.querySelector<HTMLElement>('#lessons button:not(:disabled)'))?.focus() }
function resume() { sound.begin(); voice.hold(false); paused = false; shut(); $('menu').hidden = true; $('report').hidden = $('trip').hidden = true; (document.activeElement as HTMLElement)?.blur() }
/** Puts another car under the driver. A lesson that was under way starts again from the menu. */
function setCar(id: CarId) {
  setHot(null); held = null; going = null; from = null; play.end('left'); opt.car = id; save(); use(id); cabin.keyUp(); cabin.build(); phoneSpot(); cabin.group.add(phone.group); sound.tune(); if (started) { runs++; started = false; tour.end(); teacher.end(); voice.reset(); for (const m of Object.values(world.markers)) m.visible = false } Object.assign(cabin.sw, { belt: false, key: 0, signal: 0, hazard: false }); Object.assign(car, { engineOn: false, we: 0, gear: 0, boost: 0, stalled: false }); car.place(car.x, car.z, car.yaw); size(); garage(); table(); $('resume').hidden = !started; void travel(scene0)
}
function garage() { { const p = place(); $<HTMLImageElement>('zonePic').src = `./menu/zone-${p.id}.webp`; $('zoneName').textContent = opt.home ? 'Il tuo posto' : p.name; $('zoneAbout').textContent = opt.home ? 'Il punto di partenza che hai salvato.' : p.about; $<HTMLButtonElement>('myZone').disabled = !ready; document.querySelectorAll<HTMLButtonElement>('#zones button').forEach(b => { const on = !opt.home && b.dataset.zone === p.id; b.classList.toggle('main', on); b.setAttribute('aria-pressed', String(on)); b.querySelector('em')!.textContent = on ? 'Parti da qui' : ''; if (on) b.dataset.first = ''; else delete b.dataset.first }) } const c = CARDS[opt.car]; $<HTMLImageElement>('myPic').src = `./menu/car-${opt.car}.webp`; $('myName').textContent = c.name; $('myFig').textContent = `${c.hp} CV, ${c.gears} marce, ${c.top} km/h. ${c.about}`; $<HTMLButtonElement>('myCar').disabled = !ready; document.querySelectorAll<HTMLButtonElement>('#cars button').forEach(b => { const on = b.dataset.car === opt.car; b.classList.toggle('main', on); b.setAttribute('aria-pressed', String(on)); b.querySelector('em')!.textContent = on ? 'La tua auto' : ''; if (on) b.dataset.first = ''; else delete b.dataset.first }) }
let prompted = '', runs = 0, idle = 0, cardReady = false
/** Puts the car where this lesson starts. */
function spot(l: Lesson) {
  if (onRoad(l)) { const h = home(); car.place(h.x - O.x, h.z - O.z, h.yaw) } else if (l === 'pad') car.place(YARD.x - 50, -4, Math.PI / 2); else if (l === 'hill') car.place(YARD.x + 40, 33, 0); else if (l === 'bay') car.place(YARD.x - 32, -14, Math.PI / 2); else car.place(YARD.x - 27, 24.5, Math.PI / 2)
}
const onRoad = (l: Lesson) => ['street', 'free', 'session', 'exam', 'trip'].includes(l)
function begin(l: Lesson) { if (l !== 'trip') { going = null; from = null } if (onRoad(l) && !world.holds(home().x, home().z)) return void travel(() => begin(l))
  lesson = l; started = true; tour.end(); assist.reset(); look.glance = look.help = 0; teacher.level = opt.level; voice.reset(); teacher.end(); play.begin(l, { car: opt.car, place: opt.home ? 'own' : opt.place, night: !!opt.night, rain: !!opt.rain }); cabin.keyUp(); cabin.keyHeld = 0; startHeld = ''; const s = cabin.sw; Object.assign(s, { belt: false, key: 0, signal: 0, hazard: false, wipers: 0, lights: 0, high: false }); cabin.hbOn = true; Object.assign(car, { engineOn: false, we: 0, gear: 0, stalled: false }); Object.assign(car.c, { throttle: 0, brake: 0, clutch: 0, steer: 0, handbrake: 1 }); look.yaw = look.pitch = 0
  spot(l); if (l === 'trip') kerbSide()
  for (const [k, m] of Object.entries(world.markers)) m.visible = k === l; streetName = ''; licence.reset(); cabin.wasParked = true; police.reset(); police.on = car.x < 1000; police.update(0); coach.begin(l); spoken = ''; idle = 0; const run = ++runs; coach.onEnd = r => { play.end('done', { bad: r.bad.join('; ') }); voice.reset(); voice.say(r.say, 2); setTimeout(() => { if (run === runs) card(r.title, r.sum, r.bad.map(t => ({ t, bad: false })), r.good, '', r.next) }, 1600) }; coach.restart = () => { if (onRoad(l) && !world.holds(home().x, home().z)) return void travel(() => coach.restart()); const h = cabin.hbOn; spot(l); cabin.hbOn = h; assist.reset(); cabin.shiftTo(0); say('Riproviamo da capo.') }; if (l === 'free') voice.say('Guida libera. Vai dove vuoi. Quando vuoi finire, apri il menu.', 2); honkT = -99; resume(); if (l === 'session' || l === 'exam') teacher.begin(l === 'exam'); if (l === 'trip' && going) { watch = new Watch(); teacher.begin(false, tripPlan(going)) } if (l === 'pad') tour.begin(opt.level)
}
/** The cards. With a controller that is new here, the tour of its buttons comes first. */
/** The gate of this car's gearbox, with the lever where the hand left it */
let gateCar = ''
function shiftGate() {
  const at = Object.entries(GATE).filter(([g]) => g !== '0').map(([, p]) => p), xs = at.map(p => p[0]), lo = Math.min(...xs), w = 72 / (Math.max(...xs) - lo), X = (v: number) => (14 + (v - lo) * w).toFixed(1), Y = (v: number) => (50 - v * 34).toFixed(1)
  if (gateCar !== opt.car) { gateCar = opt.car; $('gateP').setAttribute('d', at.map(([x, y]) => `M${X(x)} 50V${Y(y)}`).join('') + 'M14 50H86') }
  $('gateD').setAttribute('cx', X(cabin.lever.x)); $('gateD').setAttribute('cy', Y(cabin.lever.y))
}
let gateKey = '', wanted: Lesson = 'session'
function gate() {
  const pad = !!input.raw0, first = pad && !opt.learned.real, key = [ready, pad, first].join(); if (key === gateKey) return; gateKey = key
  document.querySelectorAll<HTMLButtonElement>('#lessons button').forEach(b => { const tour = b.dataset.lesson === 'pad'; b.disabled = !ready || tour && !pad; const main = b.dataset.lesson === (first ? 'pad' : 'session'); b.classList.toggle('main', main); if (main) b.dataset.first = ''; else delete b.dataset.first; b.querySelector('em')!.textContent = tour && !pad ? 'Collega un controller' : main ? first ? 'Comincia da qui' : 'Consigliata' : '' })
  const c = $('padChip'); c.classList.toggle('ok', pad); c.textContent = pad ? 'Controller collegato' : 'Collega un controller o usa la tastiera'
}
function choose(l: Lesson) { sound.begin(); wanted = l; if (l === 'trip') return void maps(); if (l !== 'pad' && input.raw0 && !opt.learned.real) open('pAsk'); else begin(l) }
const learnt = () => { opt.learned = { ...opt.learned, real: true }; save(); gate() }
$('askYes').onclick = () => begin('pad'); $('askNo').onclick = () => { learnt(); if (wanted === 'trip') void maps(); else begin(wanted) }
// ---- going somewhere: the map, the drive there, and its review
let going: Go | null = null, from: { x: number; z: number; yaw: number } | null = null, watch = new Watch(), atlas: Atlas | null = null, nav: Maps | null = null, driving = false, reviewMap: MapView | null = null
/** Where the car is in the whole city */
const here = (): [number, number] => [car.x + O.x, car.z + O.z]
const tripPlan = (g: Go) => ({ name: g.to.name, secs: 0, metres: 0, plan: (x: number, z: number, yaw: number) => { const p = atlas!.route({ x: x + O.x, z: z + O.z, yaw }, g.to.p); return p && { route: new Route(world.adj as never, new Map(world.pos), 850, world.circuit).follow(p, O.x, O.z), secs: p.secs } } })
/** Opens the map. On the road, the car waits and the new trip starts from where it stands. */
async function maps(on = started && !paused) {
  if (!ready || moving) return; const live = on && car.x < 1000 && !['session', 'exam', 'street'].includes(lesson); if (!paused) pause(); driving = live; open('pMaps'); $('mapWait').hidden = !!atlas
  if (!atlas) try { atlas = await Atlas.load(PLACES.map(p => ({ name: p.name, kind: 'Zona', p: [p.at[0], p.at[1]] }))); nav = new Maps(atlas, atlas.zones[0], ['Colosseo', 'Fontana di Trevi', 'Città del Vaticano, San Pietro', 'Pantheon', 'Circo Massimo', 'Castel Sant’Angelo', 'Stadio Olimpico'].map(n => atlas!.poi.find(h => h.name === n)).filter(h => !!h), depart); $('mapWait').hidden = true } catch { atlas = null; $('mapWait').textContent = 'La mappa non si è caricata. Controlla la connessione, chiudi e riprova.'; return }
  const h = home(); nav!.open(live ? { name: 'La tua posizione', kind: '', p: here() } : opt.home ? { name: 'Il tuo posto', kind: '', p: [h.x, h.z] } : { name: place().name, kind: 'Zona', p: [place().at[0], place().at[1]] }, live ? { x: car.x + O.x, z: car.z + O.z, yaw: car.yaw } : null); if (!document.body.classList.contains('bypad')) $('mapTo').focus(); else document.querySelector<HTMLElement>('#mapList button')?.focus()
}
function depart(g: Go) {
  const live = driving && !!nav!.heading; driving = false; going = g; shut()
  if (live) { noteT = 0; $('note').className = ''; play.end('left'); play.begin('trip', { car: opt.car, place: 'road' }); lesson = 'trip'; runs++; licence.reset(); police.reset(); police.on = true; coach.begin('trip', true); teacher.end(); watch = new Watch(); for (const m of Object.values(world.markers)) m.visible = false; resume(); teacher.begin(false, tripPlan(g), true); return }
  const s = atlas!.snap(...g.from.p)!, own = home(); from = Math.hypot(own.x - g.from.p[0], own.z - g.from.p[1]) < 5 ? { ...own } : { x: s.p[0], z: s.p[1], yaw: Math.atan2(s.dir[0], -s.dir[1]) }; begin('trip')
}
/** A free place at the kerb near the start of the trip, facing the way the street goes */
function kerbSide() {
  const h = home(), X = h.x - O.x, Z = h.z - O.z, own = opt.home && Math.hypot(opt.home.x - h.x, opt.home.z - h.z) < 1 || PLACES.some(p => Math.hypot(p.at[0] - h.x, p.at[1] - h.z) < 1); if (own) return; let best = 1e9, at: [number, number, number] | null = null
  for (const [n, es] of world.adj) { const p = world.pos.get(n)!; if (Math.hypot(p[0] - X, p[1] - Z) > 260) continue; for (const e of es) { if (e.road.kind === 'service' || e.road.ring) continue; const [dx, dz] = e.dir, o = e.road.w / 2 - 1.05; for (let t = 9; t < e.len - 9; t += 3) { const x = p[0] + dx * t - dz * o, z = p[1] + dz * t + dx * o, d = Math.hypot(x - X, z - Z); if (d >= best || !world.isRoad(x, z) || world.isRoad(x - dz * 2.3, z + dx * 2.3)) continue; if (people.zebras.some(q => Math.hypot(q.p[0] - x, q.p[1] - z) < 8) || world.parkedAt.some(q => { const a = (q[0] - x) * dx + (q[1] - z) * dz, l = Math.abs(-(q[0] - x) * dz + (q[1] - z) * dx); return l < 2.6 && a > -6 && a < 11 })) continue; best = d; at = [x, z, Math.atan2(dx, -dz)] } } }
  if (at) car.place(...at)
}
/** The review of a trip: marks, every mistake on the map, and what to work on */
function showTrip(r: Report) {
  const g = going!, v = watch.result(licence), ok = r.trip!.arrived; play.end('done', { arrived: ok, score: v.score, km: +v.km.toFixed(1) }); const run = runs, past = (() => { try { return JSON.parse(localStorage.getItem('trips') || '[]') as { s: number }[] } catch { return [] } })(), best = Math.max(0, ...past.map(q => q.s)), fair = v.km > .4; if (ok && fair) try { localStorage.setItem('trips', JSON.stringify([...past, { s: v.score, km: +v.km.toFixed(1), d: Date.now() }].slice(-30))) } catch { /* private window */ }
  voice.say(`${ok ? 'Sei a destinazione.' : 'Viaggio interrotto.'} ${fair ? `Il tuo voto è ${v.score} su 100. ${v.word}.` : ''} ${v.tips[0] || ''}`, 2); setTimeout(() => { if (run === runs) sheet(g, v, ok, r.trip!.cm, fair, ok && fair && past.length ? v.score > best ? 'È il tuo voto migliore finora.' : `Il tuo voto migliore è ${best}.` : '') }, ok ? 1200 : 0)
}
function sheet(g: Go, v: Review, ok: boolean, cm: number, fair: boolean, record: string) {
  pause(true); $('menu').hidden = true; $('trip').hidden = false; $('trip').scrollTop = 0; const el = (t: string, s: string, c = '') => { const e = document.createElement(t); e.textContent = s; if (c) e.className = c; return e }
  $('triT').textContent = `${ok ? 'Destinazione raggiunta' : 'Viaggio interrotto'}: ${g.to.name}`; $('triN').textContent = fair ? String(v.score) : '–'; $('triW').textContent = fair ? v.word : 'Troppo poca strada per un voto'; $('triR').textContent = record; const ring = $('triO'); ring.style.setProperty('--v', String(fair ? v.score : 0)); ring.dataset.g = v.score >= 75 ? 'good' : v.score >= 60 ? 'fair' : 'poor'
  $('triS').textContent = `${far(v.km * 1000)} in ${mins(v.min * 60)}, media ${Math.round(v.avg)} km/h, massima ${Math.round(v.top)} km/h.${ok ? ` Parcheggio a ${cm} cm dal marciapiede.` : ''}`; $('triL').textContent = `Patente: restano ${v.points} punti su 20. Multe: ${v.fines ? `da ${v.fines} €` : v.unknown ? '' : 'nessuna'}${v.unknown ? `${v.fines ? ', più ' : ''}${v.unknown} con importo non confermato` : ''}.`; $('triE').textContent = v.grave ? `Errori gravi: ${v.grave}. All’esame ne basta uno per non passare.` : 'Nessun errore grave.'; $('triE').className = v.grave ? 'bad' : 'ok'
  $('triM').replaceChildren(...(fair ? v.marks : []).map(m => { const d = el('div', ''), b = el('i', ''), u = el('u', ''); u.style.transform = `scaleX(${m.v / 100})`; b.append(u); d.dataset.g = m.v >= 75 ? 'good' : m.v >= 60 ? 'fair' : 'poor'; d.append(el('b', m.name), el('strong', String(m.v)), b, el('span', m.why)); return d }))
  $('triB').replaceChildren(...(v.slips.length ? v.slips.map((s, i) => { const l = el('li', ''), b = el('button', '', s.bad ? 'bad' : ''); b.append(el('em', String(i + 1)), el('b', s.n > 1 ? `${s.t} (${s.n} volte)` : s.t), el('span', [s.street, s.info].filter(Boolean).join(', '))); b.onclick = () => { reviewMap!.x = s.p[0]; reviewMap!.z = s.p[1]; reviewMap!.k = .8; reviewMap!.soon() }; l.append(b); return l }) : [el('li', 'Nessun errore lungo la strada.')])); $('triA').replaceChildren(...(!fair ? ['Guida almeno 400 metri per ricevere il voto.'] : v.tips.length ? v.tips : ['Continua così. Prova un viaggio più lungo, di notte o con la pioggia.']).map(t => el('li', t)))
  reviewMap ||= new MapView($<HTMLCanvasElement>('triC'), atlas!); reviewMap.line = v.track; reviewMap.pins = [{ p: v.track[0], kind: 'from' }, ...(ok ? [{ p: v.track[v.track.length - 1], kind: 'to' as const }] : []), ...v.slips.map((s, i) => ({ p: s.p, kind: s.bad ? 'grave' as const : 'slip' as const, n: i + 1 }))]; reviewMap.fit(v.track, 46); $('triGo').focus({ preventScroll: true }); document.querySelector('#trip .side')!.scrollTop = 0
  $('triShare').textContent = 'Condividi il voto'; $('triShare').hidden = !fair; $('triShare').onclick = async () => { const text = `Ho guidato ${far(v.km * 1000)} per le vere strade di Roma, con il cambio manuale: ${v.score} su 100. Tu quanto fai?`, url = new URL('./patente/', location.href).href; try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); $('triShare').textContent = 'Copiato' } } catch { /* the driver changed their mind */ } }
}
const leaveTrip = () => { $('trip').hidden = true; voice.reset(); going = null; from = null; started = false; pause(); void travel(scene0) }
$('triMenu').onclick = leaveTrip; $('triNew').onclick = () => { $('trip').hidden = true; voice.reset(); going = null; void maps(true) }; $('triGo').onclick = () => { $('trip').hidden = true; if (going) begin('trip') }; $('quit').onclick = () => { voice.hold(false); teacher.quit() }
/** Small windows over the menu: controls, settings, music, install. */
let panel: HTMLElement | null = null, opener: HTMLElement | null = null
function open(id: string) { shut(); opener = document.activeElement as HTMLElement; panel = $(id); panel.hidden = false; (panel.querySelector<HTMLElement>('[data-first]') || panel.querySelector<HTMLElement>('.close'))!.focus() }
function shut() { if (!panel) return; panel.hidden = true; panel = null; if (paused) opener?.focus() }
/** Closing the map on the road goes straight back to driving */
function leave() { const back = driving; driving = false; shut(); if (back) resume() }
document.querySelectorAll<HTMLElement>('.panel').forEach(p => { p.onclick = e => { if (e.target === p) leave() }; p.querySelector<HTMLElement>('.close')!.onclick = leave })
for (const [b, p] of [['goPad', 'pPad'], ['goOpts', 'pOpts'], ['goMusic', 'pMusic'], ['goInfo', 'pInfo']]) $(b).onclick = () => open(p)
// ---- what players tell us
const reports = new Reports(play.id, async body => import.meta.env.PROD ? (await fetch('./api/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })).status : 204, localStorage)
const tellForm = form(reports, () => { const own = !!opt.home || !!going /* never where somebody lives */; return { lesson: started ? lesson : '', task: started ? spoken || '' : '', place: opt.home ? 'own' : opt.place, car: opt.car, level: opt.level, street: started ? street() : '', night: !!opt.night, rain: !!opt.rain, os, gfx: `${tuner.tier} ${SCALES[tuner.scale]}`, gpu: GPU.slice(0, 110), pad: !!input.raw0, v: __BUILT__, fps: Math.round(perf.fps), ...(started && !own && car.x < 1000 ? { x: Math.round(car.x + O.x), z: Math.round(car.z + O.z), yaw: +car.yaw.toFixed(2) } : {}) } }, () => leave())
const tell = () => { tellForm(); open('pRep') }; for (const b of ['goRep', 'triRep', 'cardRep']) $(b).onclick = tell; $('hudRep').onclick = () => { driving = true; pause(); tell() }; setTimeout(() => void reports.flush(), 15000)
const app = new App(); $('goApp').onclick = async () => { if (!await app.install()) open('pApp') }; $('goFull').onclick = () => void app.toggleFull(); $('goFresh').onclick = () => app.applyUpdate()
app.onRefused = () => { const t = `Il browser non ha permesso lo schermo intero. Usa ${/Mac/.test(navigator.platform) ? 'Control + Comando + F' : 'F11'}.`; if (paused) $('lead').textContent = t; else say(t) }
app.onChange = () => { $('goApp').hidden = app.installed; $('goFull').textContent = app.full ? 'Esci da schermo intero' : 'Schermo intero'; $('fresh').hidden = !app.update }; app.onChange()
addEventListener('keydown', e => { if (e.code === 'KeyT' && !e.repeat && !e.metaKey && !e.ctrlKey && !/INPUT|TEXTAREA/.test((e.target as HTMLElement).tagName)) void app.toggleFull() })
addEventListener('pointerdown', () => document.body.classList.remove('bypad'))
const menuPad = new MenuPad(() => !paused ? null : panel || (!$('report').hidden ? null : !$('trip').hidden ? $('trip') : $('menu'))); menuPad.onBack = () => { if (panel) leave(); else if (!$('trip').hidden) leaveTrip(); else if (started) resume() }
/** The controller picture while driving: big with names, small, or put away. */
function padSize(v: PadSize) { opt.pad = v; save(); padLook() }
function padLook() { const s = opt.pad === 'small'; guide.small(s); $('pad').className = opt.pad; $('pad').style.setProperty('--k', String(opt.padScale)); $('padSize').textContent = s ? 'Ingrandisci' : 'Riduci'; $<HTMLSelectElement>('oPad').value = opt.pad }
$('padSize').onclick = () => padSize(opt.pad === 'small' ? 'big' : 'small'); $('padHide').onclick = () => { padSize('off'); say('Nascosto. Per rivederlo, tieni premuto View o premi G.') }; $('padShow').onclick = () => padSize('big')
$('oPad').onchange = e => padSize((e.target as HTMLSelectElement).value as PadSize); { const r = $<HTMLInputElement>('oPadScale'); r.value = String(opt.padScale); r.oninput = () => { opt.padScale = +r.value; save(); padLook() } } { const n = $<HTMLInputElement>('oNav'); n.checked = opt.nav; n.onchange = () => { opt.nav = n.checked; save() } }
tour.onStep = s => voice.say(`${s.t}. ${s.how}`, 2)
tour.onDone = () => { play.end('done'); learnt(); voice.say('Ottimo lavoro. Conosci tutti i pulsanti. Ora scegli una lezione.', 2); say('Tutorial completato.'); setTimeout(() => { if (lesson === 'pad' && !tour.active) pause(true) }, 2600) }
addEventListener('keydown', e => { if (e.code === 'Enter' && !paused && tour.active) tour.skip() })
function table() { gate(); $('keys').innerHTML = '<tr><th>Controller</th><th>Che cosa fa</th></tr>' + Object.entries(NAMES).map(([k, n]) => `<tr><td>${n}</td><td>${BUTTONS[opt.level][k]}</td></tr>`).join('') + '<tr><th>Tastiera</th><th>Che cosa fa</th></tr>' + [['W, S, A, D', 'Gas, freno, sterzo'], ['Q, E', 'Freccia sinistra, destra'], ...(opt.level === 'easy' ? [['X', 'Avanti, retromarcia']] : [[`da 1 a ${SPEC.top}, N, R`, 'Marce']]), ...(opt.level === 'real' ? [['Maiusc', 'Frizione']] : []), ['Spazio', 'Freno a mano'], ['I', 'Motore (tieni premuto), clacson'], ['B, L, V, J', 'Cintura, luci, tergicristalli, quattro frecce'], ['M', 'Mappa: scegli una destinazione'], ['G', 'Disegno del controller: grande, piccolo, nascosto'], ['T', 'Schermo intero'], ['Esc', 'Menu']].map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')
  $('lvTip').textContent = 'Tieni premuto il grilletto sinistro (frizione), poi tocca B o X. Tieni premuto B o X per il folle. Da fermo, X va direttamente in prima. Premi insieme le due levette per le quattro frecce.' }
for (const [k, v] of Object.entries(LESSONS)) { const b = document.createElement('button'); b.disabled = true; b.dataset.lesson = k; b.innerHTML = `<img src="./menu/${k}.webp" alt="" width="480" height="270"><em></em><b>${v.name}</b><span>${v.about}</span>`; b.onclick = () => choose(k as Lesson); $('lessons').append(b) }
for (const id of CAR_IDS) { const c = CARDS[id], b = document.createElement('button'); b.dataset.car = id; b.innerHTML = `<img src="./menu/car-${id}.webp" alt="" width="480" height="270" loading="lazy"><em></em><b>${c.name}</b><span>${c.about}</span><dl><div><dt>Potenza</dt><dd>${c.hp} CV</dd></div><div><dt>Velocità</dt><dd>${c.top} km/h</dd></div><div><dt>Scatto</dt><dd>${c.sprint}</dd></div><div><dt>Peso</dt><dd>${c.weight} kg</dd></div><div><dt>Cambio</dt><dd>${c.gears} marce</dd></div><div><dt>Trazione</dt><dd>${c.drive}</dd></div></dl><span class="eng">${c.engine}</span>`; b.onclick = () => { if (id !== opt.car) setCar(id); shut() }; $('cars').append(b) }
for (const p of PLACES) { const b = document.createElement('button'); b.dataset.zone = p.id; b.innerHTML = `<img src="./menu/zone-${p.id}.webp" alt="" width="480" height="270" loading="lazy"><em></em><b>${p.name}</b><span>${p.about}</span>`; b.onclick = () => { shut(); if (p.id !== opt.place || opt.home) setPlace(p.id) }; $('zones').append(b) }
$('myZone').onclick = () => { $('zoneNote').textContent = started ? 'Se cambi zona, la guida in corso finisce e scegli di nuovo la lezione.' : 'Puoi guidare in tutta Roma, dentro il Raccordo. Scegli da dove partire: le strade continuano da una zona all’altra.'; open('pZones') }
$('myCar').onclick = () => { $('carNote').textContent = started ? 'Se cambi auto, la guida in corso finisce e scegli di nuovo la lezione.' : 'Ogni auto ha il suo motore, le sue marce, il suo peso e il suo suono.'; open('pCars') }
$('resume').onclick = resume; $('repClose').onclick = () => { $('report').hidden = true; voice.reset(); pause() }; $('repAgain').onclick = () => { $('report').hidden = true; begin(lesson) }; $('padSet').onclick = () => { input.setup = { step: 0, map: {}, base: null, wait: false } }; $('padSkip').onclick = () => input.next(); $('padReset').onclick = () => { if (input.raw0) { delete input.maps[input.raw0.id]; localStorage.setItem('padmaps', JSON.stringify(input.maps)) } }; padLook()
/** The text as it should be read out: no symbols, no second name for a button. */
const aloud = (t: string) => t.replace(/ \/ [△○□✕]/g, '').replace('View / Share', 'View').replace(/(\d) cm\b/g, '$1 centimetri')
/** The result of a lesson, on top of the stopped picture. The voice goes on talking. */
function card(title: string, sum: string, bad: { t: string; bad: boolean }[], good: string[], stop: string, next: string) {
  pause(true); $('menu').hidden = true; $('report').hidden = false; const li = (t: string) => { const e = document.createElement('li'); e.textContent = t; return e }
  $('repT').textContent = title; $('repS').textContent = sum; $('repBad').replaceChildren(...(bad.length ? bad.map(l => { const e = li(l.t); if (l.bad) e.className = 'bad'; return e }) : [li('Nessun errore.')])); $('repGood').replaceChildren(...good.map(li)); $('repStop').textContent = stop; $('repNext').textContent = next; $('repAgain').focus()
}
function showReport(r: Report) {
  if (r.trip) return showTrip(r)
  play.end('done', { pass: r.pass, points: r.points, bad: r.lines.map(q => q.t + ' ' + q.n).join('; ') })
  const run = runs; setTimeout(() => { if (run === runs) card(r.exam ? r.pass ? 'Esame superato' : 'Esame non superato' : 'Rapporto della lezione', `${r.km.toFixed(1).replace('.', ',')} km in ${Math.max(1, Math.round(r.min))} min. Patente: restano ${r.points} punti su 20. Multe: ${r.fines ? `da ${r.fines} €` : r.unknown ? '' : 'nessuna'}${r.unknown ? `${r.fines ? ', più ' : ''}${r.unknown} con importo non confermato` : ''}.`, r.lines.map(l => ({ t: l.n > 1 ? `${l.t}, ${l.n} volte` : l.t, bad: l.bad })), r.good, r.stop ? `Frenata d’emergenza: da ${Math.round(r.stop.v)} km/h a zero in ${Math.round(r.stop.m)} m, reazione ${r.stop.r.toFixed(1).replace('.', ',')} s.` : '', r.next) }, 1600)
}
// music files: pick them, or drop them on the page
function songs() { $('songN').textContent = music.songs.length ? `Brani in auto: ${music.songs.length}` : 'Ancora nessun brano. La radio in diretta funziona comunque.'; $('songClear').hidden = !music.songs.length }
music.onChange = songs; $<HTMLInputElement>('songs').onchange = e => { const t = e.target as HTMLInputElement, n = music.add(t.files || []); t.value = ''; if (n) cabin.sw.radio = true }; $('songClear').onclick = () => music.clear()
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); const n = music.add(e.dataTransfer?.files || []); if (n) { cabin.sw.radio = true; say(`Brani aggiunti: ${n}.`) } })
const bind = (id: string, k: 'shake' | 'night' | 'rain' | 'traffic' | 'seat' | 'fov' | 'sens' | 'vol', env = false) => { const e = $<HTMLInputElement>(id); e.value = String(opt[k]); e.oninput = () => { opt[k] = +e.value; save(); apply(env) } }
function people_() { if (traffic) traffic.count = Math.min(opt.traffic, Q().cars); if (people) people.count = Q().people }
/** Puts the level of quality.ts to work */
function level() {
  const L = Q(), s = sun.shadow; if (s.mapSize.x !== L.shadow) { s.map?.dispose(); s.map = null; s.mapSize.set(L.shadow, L.shadow) } Object.assign(s.camera, { left: -L.box, right: L.box, top: L.box, bottom: -L.box }); s.camera.updateProjectionMatrix()
  post.set(L.samples, L.full); cam.far = L.view; world.detail(L.k, L.view); document.body.classList.toggle('light', tuner.tier !== 'high'); people_(); size(); if (skies.sky) atmosphere(); fresh = 9
}
const apply = (env: boolean) => { sound.volume = opt.vol; cabin.seat = opt.seat; people_(); $('feet').hidden = !opt.feet; size(); if (env) atmosphere() }
bind('oTime', 'night', true); bind('oRain', 'rain', true); bind('oTraffic', 'traffic'); bind('oSeat', 'seat'); bind('oFov', 'fov'); bind('oSens', 'sens'); bind('oVol', 'vol'); bind('oShake', 'shake'); { const f = $<HTMLInputElement>('oTalk'); f.checked = voice.on = opt.talk; f.onchange = () => { voice.on = opt.talk = f.checked; if (!f.checked) voice.stop(); save() } } { const f = $<HTMLInputElement>('oPlays'); f.checked = play.on; f.onchange = () => { play.on = opt.plays = f.checked; play.queue = []; save() } } { const f = $<HTMLInputElement>('oFeet'); f.checked = opt.feet; f.onchange = () => { opt.feet = f.checked; save(); apply(false) } }
$('setHome').onclick = () => { if (car.x > 1000) return say('Prima guida su strada, poi salva il posto.', true); opt.home = { x: car.x + O.x, z: car.z + O.z, yaw: car.yaw }; save(); garage(); say('Salvato. Le guide ora partono da qui.') }; $('clearHome').onclick = () => { delete opt.home; save(); garage(); say('Punto di partenza ripristinato.') }
function size() { renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(Q().px / Math.max(1, innerWidth * innerHeight))) * SCALES[tuner.scale]); fresh = 9; renderer.setSize(innerWidth, innerHeight, false); cam.fov = opt.fov; cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix() }
addEventListener('resize', size); { const g = $<HTMLSelectElement>('oGfx'); g.value = opt.gfx; g.onchange = () => { opt.gfx = g.value as Gfx; delete opt.found; { const t = opt.gfx === 'auto' ? guess(GPU, navigator.hardwareConcurrency) : opt.gfx; tuner.tier = MIN || t === 'min' ? START.tier : t; $('gfxNew').hidden = t === START.tier } tuner.scale = 0; tuner.done = opt.gfx !== 'auto'; save(); level() } }
$('pOpts').addEventListener('input', () => { fresh = 9 })

// ---- frame
let plateT = 0, licV = '', licT = 0, honkT = -99, spoken = '', headY = 0, headV = 0, lastVy = 0; let last = 0, streetName = '', nameT = 0, frame = 0, still = 0, wasStall = false, kerbT = 0, bite = 0; const eye = new THREE.Vector3(), perf = { fps: 60, calls: 0, tris: 0 }
const bar = (id: string, v: number) => { $(id).style.transform = `scaleX(${Math.max(0, Math.min(1, v))})` }
/** Says each new instruction once, and again when the driver has been waiting for a while. */
function prompt(dt: number) { const st = coach.now; if (st) { idle = voice.talking ? 0 : idle + dt; const fresh = st.id !== spoken; if (fresh || idle > (Math.abs(car.kmh) < 1 ? 11 : 22)) { spoken = st.id; idle = 0; if (st.now || voice.heard.at(-1) === prompted) voice.reset(); voice.say(prompted = aloud(st.now ? `${st.t}.` : `${st.t}. ${st.how}`), st.now ? 3 : 2, 16000) } } }
function hud(dt: number) {
  if (noteT > 0 && (noteT -= dt) <= 0) $('note').className = ''
  if (subT > 0 && (subT -= dt) <= 0) $('sub').className = ''
  { const n = teacher.phase !== 'prep' ? teacher.turn() : null, show = !paused && teacher.active && teacher.phase !== 'prep'; $('nav').hidden = !show; if (show) { const far = !n || n.d > 160, k = teacher.phase === 'pull' || teacher.phase === 'final' ? 'park' : teacher.phase === 'parked' ? 'go' : far ? 'straight' : n.t.kind; $('navA').style.transform = `rotate(${({ left: -90, right: 90, slightleft: -40, slightright: 40, park: 45, ringout: 60, ring: n ? n.t.angle * 57.3 : 0 } as Record<string, number>)[k] || 0}deg)`; $('navT').textContent = k === 'park' ? 'Parcheggia a destra' : k === 'go' ? 'Parti quando vuoi' : far ? 'Segui la strada' : ({ left: 'Gira a sinistra', right: 'Gira a destra', slightleft: 'Tieni la sinistra', slightright: 'Tieni la destra', straight: 'Vai dritto', ring: `Rotonda: ${n.t.exit}ª uscita`, ringout: 'Esci dalla rotonda' })[n.t.kind]; const m = k === 'park' && teacher.spot ? Math.max(0, teacher.spot.s - teacher.s) : !far && k !== 'go' ? n!.d : -1; $('navD').textContent = m < 0 ? '' : `${Math.round(m / 5) * 5} m` } }
  if (!paused) { const n = teacher.active && teacher.phase !== 'prep' ? teacher.turn() : null, on = !$('nav').hidden, rt = teacher.active && (teacher.phase !== 'prep' || going) ? teacher.route : null; phone.update(dt, { x: car.x, z: car.z, yaw: car.yaw, kmh: car.kmh, limit: world.limitAt(world.nearest(car.x, car.z).road), street: car.x > 1000 ? 'Piazzale' : streetName, text: on ? $('navT').textContent! : '', metres: on && $('navD').textContent ? parseInt($('navD').textContent!) : -1, turn: ({ left: -Math.PI / 2, right: Math.PI / 2, slightleft: -.7, slightright: .7, ringout: 1, ring: n ? n.t.angle : 0 } as Record<string, number>)[on && n && n.d <= 160 ? n.t.kind : ''] || 0, route: rt ? Array.from({ length: 34 }, (_, i) => rt.pointAt(Math.min(rt.length, teacher.s + i * 8)).p) : null, clock: new Date().toTimeString().slice(0, 5), ask: !teacher.active && !tour.active && car.x < 1000 && lesson !== 'street', eta: going && teacher.active && teacher.phase !== 'final' ? `${new Date(Date.now() + teacher.left.s * 1000).toTimeString().slice(0, 5)}|${mins(teacher.left.s)}, ${far(teacher.left.m)}` : undefined }); $('navE').textContent = going && teacher.active && teacher.phase !== 'final' ? `Arrivo alle ${new Date(Date.now() + teacher.left.s * 1000).toTimeString().slice(0, 5)}, ancora ${far(teacher.left.m)}` : '' }
  $('lic').hidden = paused || !police.on; $('licP').textContent = String(licence.points); $('licF').textContent = licence.fines ? `${licence.fines} €` : '0 €'
  const st = coach.now, tk = !st && teacher.active ? teacher.task : null; $('step').hidden = paused || !st && !tk; $('step').className = tk ? `task${$('nav').hidden || !opt.nav ? ' top' : going ? ' trip' : ''}${tk.go ? ' free' : tk.wait ? ' wait' : ''}` : ''; if (tk) { for (const [i, t] of [['stepN', tk.go ? 'Vai' : tk.wait ? 'Aspetta' : 'Adesso'], ['stepT', tk.t], ['stepH', tk.h]]) if ($(i).textContent !== t) $(i).textContent = t } if (st) { $('stepN').textContent = `Passo ${coach.i + 1} di ${coach.steps.length}`; $('stepT').textContent = st.t; $('stepH').textContent = st.how }
  { const on = !paused && !!input.pad && !tour.active, g = on && opt.pad !== 'off'; $('pad').hidden = !g; $('padShow').hidden = !on || g; if (g) { guide.update(opt.level, input.pad!); if ($('padSay').textContent !== guide.said) $('padSay').textContent = guide.said } $('gearN').hidden = paused; if (!paused) $('gearN').textContent = opt.level === 'easy' ? !car.engineOn ? 'Motore spento' : cabin.hbOn ? 'Freno a mano' : assist.back ? 'Retromarcia' : 'Avanti' : car.gear < 0 ? 'R' : car.gear ? String(car.gear) : 'N'; $('fC').parentElement!.hidden = opt.level !== 'real' } $('feet').hidden = paused || !opt.feet; for (const [i, v] of [['fC', car.c.clutch], ['fB', car.c.brake], ['fG', car.c.throttle]] as const) $(i).style.setProperty('--v', v.toFixed(2)); if (!paused) shiftGate()
  if ((nameT -= dt) < 0) { nameT = .5; const n = car.x > 1000 ? 'Piazzale' : world.nearest(car.x, car.z).road?.name || ''; if (n && n !== streetName) { streetName = n; $('street').textContent = n; plateT = 6 } $('street').hidden = paused || !streetName }
  plateT -= dt; $('street').classList.toggle('gone', plateT < 0); { const v = `${licence.points} ${licence.fines}`; if (v !== licV) { licV = v; licT = 8 } licT -= dt; $('lic').classList.toggle('gone', licT < 0) } document.body.classList.toggle('nonav', !opt.nav)
  { const s = tour.step, on = !paused && !!s; $('tour').hidden = !on; if (s && on) { const ok = tour.praise > 0; $('tour').className = (s.drive ? 'small' : '') + (ok ? ' ok' : ''); $('tourN').textContent = `${tour.i + 1} di ${tour.steps.length}`; $('tourT').textContent = ok ? 'Bene' : s.t; const h = tour.hint || s.how; if ($('tourH').textContent !== h) $('tourH').textContent = h; $('tourH').className = tour.hint ? 'warn' : ''; $('tourB').style.transform = `scaleX(${(tour.i + (ok ? 1 : 0)) / tour.steps.length})`; if (input.pad) bigPad.update(tour.level, input.pad); bigPad.mark(s.keys, ok) } }
  if (paused && !$('report').hidden && !panel) { const p = input.raw0, a = !!p?.buttons[0]?.pressed, b = !!p?.buttons[1]?.pressed; document.querySelectorAll<HTMLElement>('.padkey').forEach(e => { e.hidden = !p }); if (!a && !b) cardReady = true; else if (cardReady) { cardReady = false; $(a ? 'repAgain' : 'repClose').click() } } else cardReady = false
  if (paused) { gate(); const p = input.raw0, q = input.setup; const msg = !p ? 'Nessun controller rilevato. Clicca una volta su questa pagina, poi premi A sul controller.' : q ? `${q.step + 1} di ${SETUP.length}: ${q.wait && q.base ? 'lascia…' : SETUP[q.step][1]}` : `Collegato: ${p.id.replace(/\(.*/, '')}. ${p.mapping === 'standard' || input.maps[p.id] ? 'Muovi le levette e i grilletti: le barre devono seguirti.' : 'I suoi pulsanti hanno numeri insoliti. Clicca “Configura il controller”.'}`; if ($('padName').textContent !== msg) $('padName').textContent = msg; $('padSkip').hidden = !q; $<HTMLButtonElement>('padSet').disabled = !p || !!q; $('padReset').hidden = !p || !!q || !input.maps[p.id]; bar('bC', input.raw.clutch); bar('bB', input.raw.brake); bar('bG', input.raw.throttle); const s = input.raw.steer, u = $('bS').style; u.transform = `translateX(${s > 0 ? 50 : 50 + s * 50}%) scaleX(${Math.abs(s) / 2})` }
}
let waitT = 0
function step(dt: number) {
  if (moving) return world.work(24); if (paused) world.work(3); else if (world.edge(car.x, car.z)) { if ((waitT -= dt) < 0) { waitT = 4; say('Un attimo: carico le prossime strade…') } return world.work(24) } else world.follow(car.x, car.z, dt)
  music.update(dt, cabin.sw.radio && !!cabin.sw.key, cabin.sw.volume, paused, opt.vol); input.read(dt, car, cabin.pedalMouse, cabin.sw.city, paused); menuPad.update(dt, input.pad, !!input.setup)
  if (paused) { if (scenic()) { show.update(dt); world.update(dt); world.lod(dt, show.at[0], show.at[2]); traffic.update(dt, car, world.dyn); people.update(dt, car, traffic.cars) } return }
  // one button for the engine: hold to start; horn while driving; hold when stopped to switch off
  if (input.start) { if (!startHeld) { startHeld = !car.engineOn ? 'crank' : Math.abs(car.speed) > .5 ? 'horn' : 'stop'; holdT = 0; if (startHeld === 'crank') { cabin.keyDown(); if (cabin.keyHeld) cabin.keyHeld = .5 } } if (startHeld === 'horn') input.horn = true; if (startHeld === 'stop' && (holdT += dt) > .6) { cabin.keyDown(); startHeld = 'done' } } else if (startHeld) { if (startHeld === 'crank') cabin.keyUp(); startHeld = '' }
  if (cabin.lever.drag && opt.level !== 'real') car.c.clutch = 1; else assist.update(dt, opt.level, cabin.hbOn, input.raw.brake, input.raw.throttle ** 1.35)
  if (cancel.update(cabin.sw.signal, car.c.steer)) cabin.signal(0)
  car.c.handbrake = cabin.hbOn ? 1 : 0; world.update(dt); world.lod(dt, dbg.at?.[0] ?? car.x, dbg.at?.[2] ?? car.z); traffic.update(dt, car, world.dyn); people.update(dt, car, traffic.cars); car.update(dt); cabin.update(dt, car.c.steer * cabin.steerLimit(), opt.rain); coach.update(dt); prompt(dt); tour.update(dt); police.update(dt); teacher.gaze.yaw = look.yaw + look.sx + look.help; teacher.gaze.pitch = look.pitch + look.sy; teacher.update(dt, coach.i >= coach.steps.length)
  { const q = people.touch(car); if (q.d < .06 && q.who && q.who.hit <= 0 && car.kmh > 2) { q.who.hit = 4; if (going) watch.person(here(), police.street); play.add('person', { street: street() }); say('Hai investito un pedone.', true); sound.play('crash', 1); coach.stats.hits++; teacher.hurt() } }
  music.duck += ((voice.talking ? .3 : 1) - music.duck) * Math.min(1, dt * 6); cabin.media = [music.line1.slice(0, 22), music.line2]
  if (car.stalled && !wasStall) { sound.play('stall'); input.rumble(.3, 1, 260); coach.stalled(); teacher.stalled(); if (going) watch.stall(here(), police.street) } wasStall = car.stalled
  if (going && teacher.active) watch.update(dt, car, look.yaw + look.sx + look.help, here(), police.street); if (car.impact > .35) { if (going) watch.hit(car.impact, here(), police.street); play.add('hit', { force: +car.impact.toFixed(1), street: street() }); sound.play('crash', car.impact); input.rumble(1, 1, 200 + car.impact * 40); if (coach.hit(car.impact)) teacher.touched(car.impact) }
  if ((kerbT -= dt) < 0 && car.kerb > .12) { kerbT = .16; sound.play('kerb', car.kerb); input.rumble(.2, car.kerb, 90) }
  if ((bite -= dt) < 0 && car.engineOn && car.gear && car.clutchSlip > 60 && Math.abs(car.clutchTorque) > 10) { bite = .1; input.rumble(.12, .1 + Math.min(.35, Math.abs(car.clutchTorque) / 200), 110) }
  sound.update(dt, car, { horn: cabin.sw.horn || input.horn, fan: cabin.sw.fan, rain: opt.rain, belt: cabin.sw.belt, key: cabin.sw.key === 1, open: (cabin.sw.winL + cabin.sw.winR) / 2, radio: 0, paused })
}
let startHeld: '' | 'crank' | 'horn' | 'stop' | 'done' = '', holdT = 0
let gazeP = 0, gazeR = 0, rock = 0, rockV = 0, clunkT = 0, wasOn = false
function view(dt: number) {
  // the engine rocks the body on its mounts when it starts, stops or stalls
  if (car.engineOn !== wasOn) { rockV += car.engineOn ? .16 : -.2; wasOn = car.engineOn } if (car.cranking && !car.engineOn) rockV += Math.sin(performance.now() * .055) * dt * 3; for (let i = 0; i < 4; i++) { const h = dt / 4; rockV += (-rock * 900 - rockV * 9) * h; rock += rockV * h }
  rig.position.set(car.x, car.y + SPEC.sag, car.z); rig.rotation.set(car.pitch, -car.yaw, -car.roll + rock * opt.shake); rig.updateMatrixWorld(true)
  const k = 1 - Math.exp(-dt * 11), sgn = (v: number) => Math.sign(v) * Math.abs(v) ** 1.4; look.sx += (-sgn(input.lookX) * 2.5 - look.sx) * k; look.sy += (-sgn(input.lookY) * .8 - look.sy) * k
  // the head helps: a glance to the side you signal, a lean into slow turns. Your own stick always wins.
  { look.glance = Math.max(0, look.glance - dt); const own = Math.abs(input.lookX) > .15 || opt.level === 'real', to = input.behind ? -2.75 : own || !opt.glance ? 0 : look.glance ? look.side < 0 ? .62 : -.78 : -car.c.steer * .38 * Math.min(1, Math.abs(car.speed) / 1.5) * (car.gear < 0 ? 0 : 1); look.help += (to - look.help) * (1 - Math.exp(-dt * (input.behind ? 12 : 6))) }
  const yaw = THREE.MathUtils.clamp(look.yaw + look.sx + look.help, -2.8, 2.8), pitch = THREE.MathUtils.clamp(look.pitch + look.sy - .10, -1.25, .9), t = Math.abs(yaw), over = Math.max(0, t - .9)
  // the head turns on the neck and leans, and your body sways with the car
  const vy = car.vy, jolt = dt > 0 ? Math.max(-14, Math.min(14, (vy - lastVy) / dt)) : 0; lastVy = vy; clunkT -= dt; if (!paused && Math.abs(jolt) > 2.2 && clunkT < 0 && Math.abs(car.speed) > 1) { clunkT = .14; sound.play('bump', Math.min(1, Math.abs(jolt) / 9)) } for (let i = 0; i < 4; i++) { const h = dt / 4; headV += (-headY * 260 - headV * 17 - jolt * .8) * h; headY += headV * h } headY = THREE.MathUtils.clamp(headY, -.03, .03)
  const T = performance.now() / 1000, idle = car.rpm > 60 ? .00035 * Math.min(1.6, 900 / Math.max(500, car.rpm)) * (car.rpm < 760 ? 3 : 1) : 0, roadV = Math.min(1, Math.abs(car.speed) / 14) * .0006, buzz = (Math.sin(T * 71) * idle + (Math.sin(T * 37.3) + Math.sin(T * 23.1 + 1)) * roadV * .5) * opt.shake
  eye.set(EYE.x - Math.sin(yaw) * .09 - Math.sign(yaw) * over * .05 - THREE.MathUtils.clamp(car.accR * .004, -.03, .03), EYE.y + opt.seat + headY * opt.shake + buzz, EYE.z - (Math.cos(yaw) - 1) * -.07 + THREE.MathUtils.clamp(car.accF * .006, -.05, .03) - Math.max(0, -pitch - .3) * .05)
  // eyes stay on the horizon while the car dives, leans and shakes around them
  if (Math.abs(car.pitch - gazeP) > .3) { gazeP = car.pitch; gazeR = car.roll } gazeP += (car.pitch - gazeP) * (1 - Math.exp(-dt * 3.2)); gazeR += (car.roll * .75 - gazeR) * (1 - Math.exp(-dt * 3.2))
  cam.quaternion.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')).premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(gazeP, -car.yaw, -gazeR, rig.rotation.order))); cam.position.copy(cabin.group.localToWorld(eye.clone())); cam.updateMatrixWorld()
  const at = dbg.at || (scenic() ? show.at : null), to = dbg.at ? dbg.to! : show.to; $('veil').hidden = !scenic()
  if (at) { cam.position.set(at[0], world.height(at[0], at[2]) + at[1], at[2]); cam.lookAt(to[0], world.height(to[0], to[2]) + to[1], to[2]); cam.updateMatrixWorld() } rig.visible = !at
  const S = cabin.sw, lit = S.key ? S.lights : S.lights ? 1 : 0, hi = S.high && S.lights === 2 || input.flash; for (const b of beams) { b.intensity = hi ? 900 : lit === 2 ? 420 : 0; b.target.position.y = hi ? .6 : -.5; b.target.updateMatrixWorld() } tails.intensity = (car.c.brake > .05 ? 14 : 0) + (lit ? 3 : 0); dashGlow.intensity = opt.night && S.key ? .05 : 0
  if (scenic()) { const d = new THREE.Vector3(to[0] - at![0], 0, to[2] - at![2]).normalize(); sun.target.position.set(at![0], world.height(at![0], at![2]), at![2]).addScaledVector(d, 28) } else sun.target.position.set(car.x, car.y, car.z).addScaledVector(new THREE.Vector3(Math.sin(car.yaw), 0, -Math.cos(car.yaw)), 28); const q = 2 * Q().box / Q().shadow * 8; sun.target.position.x = Math.round(sun.target.position.x / q) * q; sun.target.position.z = Math.round(sun.target.position.z / q) * q; sun.position.copy(sun.target.position).addScaledVector(opt.night ? new THREE.Vector3(.3, .9, .3).normalize() : sunDir, 130); sun.target.updateMatrixWorld()
  rain.visible = !!opt.rain; if (rain.visible) { rain.position.set(car.x, car.y - performance.now() * .008 % 6, car.z) }
}
const post = new Post(Q().samples, Q().full); post.on = !MIN; const phone = new Phone(world); phoneHit.meshes.push(phone.group.getObjectByName('screen') as THREE.Mesh); phone.group.scale.setScalar(1.18); phoneSpot(); cabin.group.add(phone.group)
function phoneSpot() { const m = SPEC.look.style === 'modern'; phone.group.position.set(m ? -.63 : -.068, m ? 1.045 : 1.06, -.43); phone.group.rotation.set(-.12, m ? .34 : -.32, 0, 'YXZ') }
const show = new Showcase($('veil')), scenic = () => ready && paused && !started && !dbg.at
const dbg: { at?: number[]; to?: number[] } = {}
const sideMirror = [1, 2]
function draw() {
  const L = Q(); renderer.shadowMap.needsUpdate = fresh > 0 || frame % L.every === 0; cabin.aimMirrors(eye); const turn = fresh > 0 ? frame : Math.floor(frame / L.mirror), list = !rig.visible || frame % L.mirror && fresh <= 0 ? [] : [cabin.mirrors[turn & 1 ? 0 : sideMirror[turn >> 1 & 1]]]
  const wasRain = cabin.rainMesh.visible; cabin.rainMesh.visible = false; for (const m of cabin.mirrors) m.holder.visible = false
  for (const m of list) { const w = m.name === 'Specchietto interno' ? 1024 : 512, W = MIN ? w / 4 : tuner.tier === 'low' ? w / 2 : w; if (m.rt.width !== W) m.rt.setSize(W, Math.round(W / m.cam.aspect)); const F = Math.min(330, L.view * (MIN ? .55 : .7)); if (m.cam.far !== F) { m.cam.far = F; m.cam.updateProjectionMatrix() } if (m !== cabin.mirrors[0]) cabin.mirrors[0].holder.visible = false; else if (MIN) cabin.group.visible = false; renderer.setRenderTarget(m.rt); renderer.clear(); renderer.render(scene, m.cam); cabin.group.visible = true } renderer.setRenderTarget(null); for (const m of cabin.mirrors) m.holder.visible = true; cabin.rainMesh.visible = wasRain; if (post.on) post.render(renderer, scene, cam); else renderer.render(scene, cam); perf.calls = renderer.info.render.calls; perf.tris = renderer.info.render.triangles
}
let calm = 0
function loop(now: number) {
  requestAnimationFrame(loop); const ms = now - last; let dt = Math.min(.2, Math.max(.001, ms / 1000 || .016)); last = now
  // behind a window or a menu nothing needs painting all the time: typing and clicking stay quick
  if (paused && ready) { calm += dt; const gap = moving ? .25 : panel || !scenic() || !Q().menu ? fresh > 0 ? .1 : 1e9 : .95 / Q().menu; if (calm < gap) { world.work(moving ? 24 : 3); input.read(dt, car, cabin.pedalMouse, cabin.sw.city, true); menuPad.update(dt, input.pad, !!input.setup); hud(dt); return } dt = Math.min(.2, calm); calm = 0 }
  if (fresh > 0) fresh--; frame++; for (let i = 0, n = Math.ceil(dt / .05); i < n; i++) step(dt / n) /* slow pictures never slow the clock down */; view(dt); if (!paused && (mouse.in || held)) setHot(held || (dragLook ? null : pick())); hud(dt); draw(); if (!paused) play.tick(dt, ms, { lesson, task: tour.active ? tour.step?.t || '' : teacher.active ? (teacher.phase === 'prep' ? 'prep ' + (coach.now?.t || '') : teacher.phase + ' ' + (teacher.task?.k || '')) : coach.now?.t || '', kmh: Math.abs(car.kmh), engine: car.engineOn, stalled: car.stalled }); play.about.pad = !!input.raw0; void play.flush()
  if (!document.hidden && !paused) { perf.fps += (1000 / Math.max(1, ms) - perf.fps) * .03; if (tuner.frame(ms)) { opt.found = [tuner.tier, tuner.scale, GPU]; save(); level() } if (tuner.poor && !MIN) { tuner.poor = false; opt.found = ['min', 0, GPU]; save() } }
}
/** Sends new shapes and pictures to the graphics card a few at a time, before they are needed */
const warmScene = new THREE.Scene(), warmTo = new THREE.WebGLRenderTarget(8, 8); warmScene.overrideMaterial = new THREE.MeshBasicMaterial(); warmScene.matrixWorldAutoUpdate = false
function warm(l: THREE.Object3D[]) { const was = l.map(o => [o.visible, o.frustumCulled]); for (const o of l) { o.visible = true; o.frustumCulled = false; const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m.map?.image && /^(plates|shops)/.test(m.name)) renderer.initTexture(m.map) } warmScene.children = l; const up = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false; renderer.setRenderTarget(warmTo); renderer.render(warmScene, cam); renderer.setRenderTarget(null); renderer.shadowMap.needsUpdate = up; warmScene.children = []; l.forEach((o, i) => { [o.visible, o.frustumCulled] = was[i] }) }
/** Size of everything the game downloads before it starts, measured at build time (vite.config.ts) */
declare const __BYTES__: number, __BUILT__: string
async function boot() {
  makeSturdy(); const lead = $('lead'); let top = 0
  net.onChange = () => { if (ready) return; top = Math.max(top, Math.min(99, Math.floor(net.bytes / __BYTES__ * 100))); $('loadB').style.transform = `scaleX(${top / 100})`; $('bigN').textContent = 'N12345'[Math.floor(top / 17)]; lead.textContent = top >= 99 ? 'Costruisco le strade…' : net.retrying ? `La connessione si è interrotta. Riprovo… ${top}%` : `Carico Roma… ${top}%` }
  try { await start() } catch (e) { net.onChange = () => {}; lead.textContent = 'Il caricamento si è interrotto. Controlla la connessione e riprova. '; const b = document.createElement('button'); b.textContent = 'Riprova'; b.className = 'quiet'; b.onclick = () => location.reload(); lead.append(b); throw e }
}
const lead_ = (t: string) => { $('lead').textContent = t }
async function start() {
  await Promise.all([world.load(...World.around(home().x, home().z)), loadSkies()])
  world.warmer = warm; world.onMove = (dx, dz) => { if (car.x < 1000) { car.x += dx; car.z += dz } traffic.moved(dx, dz); people.moved(dx, dz); police.moved(dx, dz); teacher.moved(dx, dz); scene0() }
  scene.add(world.group); traffic = new Traffic(world); people = new People(world); await people.load(t => renderer.initTexture(t)); traffic.people = people; scene.add(traffic.group, people.group); police = new Police(car, cabin, world, traffic, people, offence); teacher = new Instructor(car, cabin, world, police, people, voice, licence); teacher.onDone = showReport; teacher.key = n => coach.key(n); teacher.showSpot = p => { const m = world.markers.spot; m.visible = !!p; if (p) m.position.set(p[0], world.height(...p), p[1]) }; traffic.onHorn = d => { sound.play('beep', Math.max(.15, 1 - d / 40)); if (teacher.active && !teacher.exam && police.t - honkT > 25) honkT = police.t, voice.say('Ci stanno aspettando. Con calma, ma muoviamoci.', 1) }; songs(); level(); apply(false); const h = home(); car.place(h.x - O.x, h.z - O.z, h.yaw); scene0(); for (let i = 0; i < 60; i++) car.update(1 / 60); cabin.update(.016, 0, 0); table(); world.update(0); lead_('Preparo la grafica…'); view(.016); if (!MIN) renderer.setRenderTarget(post.target); await Promise.race([renderer.compileAsync(scene, cam), new Promise(r => setTimeout(r, 25000))]); renderer.setRenderTarget(null); ready = true; garage(); $('load').hidden = true; document.body.classList.add('ready'); $('lead').textContent = 'Le vere strade di Roma, un’auto con il cambio manuale e un istruttore accanto a te.'; gate(); size(); requestAnimationFrame(loop); setTimeout(() => void app.keep(), START.tier === 'high' ? 0 : 90000)
}
if (import.meta.env.DEV) Object.assign(window, { sim: { maps, get nav() { return nav }, get atlas() { return atlas }, get watch() { return watch }, get going() { return going }, play, tour, sound, assist, car, cabin, world, coach, input, look, perf, opt, begin, step, view, draw, cam, scene, post, phone, apply, atmosphere, get traffic() { return traffic }, get people() { return people }, get police() { return police }, get teacher() { return teacher }, music, voice, licence, dbg, travel, setPlace, O, World, get sun() { return sunDir }, renderer, get paused() { return paused } } })
void boot()
