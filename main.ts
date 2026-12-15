import { neighbourhood } from "./neighbourhood";
import { stairHeight, upperFloor } from "./route";
import * as T from "three";
import { vapour } from "./atmosphere";
import { optics } from "./optics";
import { build } from "./world";
import { ambience } from "./sound";
const menu = document.querySelector("main")!,
  entry = document.querySelector("#enter span")!,
  hint = document.querySelector("aside")!,
  sound = document.querySelector<HTMLButtonElement>("#sound")!;
let audio: ReturnType<typeof ambience> | undefined,
  muted = false,
  active = false,
  ready = false,
  loading = false;
sound.addEventListener("click", () => {
  muted = !muted;
  sound.setAttribute("aria-pressed", String(!muted));
  document
    .querySelector("#waves")!
    .setAttribute(
      "d",
      muted ? "M16 9l6 6m0-6-6 6" : "M16 8q4 4 0 8M19 5q7 7 0 14",
    );
});
document
  .querySelector("#full")!
  .addEventListener("click", () =>
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen(),
  );
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(75, 1, 0.045, 110);
camera.rotation.order = "YXZ";
camera.position.set(-0.24, 1.59, 6.56);
camera.rotation.x = 0.087;
const keys = new Set<string>();
let people: ReturnType<typeof neighbourhood>;
let compose: ReturnType<typeof optics>;
let renderer: T.WebGLRenderer,
  world: ReturnType<typeof build>,
  clock = 0,
  stride = 0,
  last = 0,
  scale = 1;
const beam = new T.SpotLight(0xffefcf, 0, 15, 0.49, 0.72);
beam.castShadow = true;
beam.shadow.mapSize.set(512, 512);
beam.shadow.camera.near = 0.065;
beam.shadow.bias = -0.0003;
beam.shadow.normalBias = 0.012;
beam.shadow.autoUpdate = false;
beam.shadow.needsUpdate = true;
beam.target.position.z = -4;
beam.position.set(0.16, -0.31, 0);
camera.add(beam, beam.target);
scene.add(camera);
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(
    Math.min(devicePixelRatio, 1.35, 1600 / innerWidth) * scale,
  );
  renderer.setSize(innerWidth, innerHeight);
}
function pause() {
  if (!active) return;
  active = false;
  keys.clear();
  people.hide();
  menu.hidden = false;
  hint.hidden = true;
  entry.textContent = "Resume";
  audio?.ctx.suspend();
  if (document.pointerLockElement) document.exitPointerLock();
}
document.addEventListener("pointerlockchange", () => {
  if (!document.pointerLockElement) pause();
});
window.addEventListener("blur", pause);
window.addEventListener("keydown", (e) => {
  if (!active) return;
  keys.add(e.code);
  if (e.code === "KeyE" && !e.repeat) people.interact();
  if (e.code === "Escape") pause();
  if (e.code === "KeyM" && !e.repeat) {
    sound.click();
    if (muted) audio?.ctx.suspend();
    else audio?.ctx.resume();
  }
  if (e.code === "KeyF" && !e.repeat) beam.intensity = beam.intensity ? 0 : 29;
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("mousemove", (e) => {
  if (!active || (!document.pointerLockElement && !e.buttons)) return;
  camera.rotation.y -= e.movementX * 0.002;
  camera.rotation.x = T.MathUtils.clamp(
    camera.rotation.x - e.movementY * 0.002,
    -1.51,
    1.51,
  );
});
const rain = new T.BufferAttribute(new Float32Array(6 * 3600), 3);
let steam: ReturnType<typeof vapour>;
const seeds = Float32Array.from(
  { length: rain.count },
  (_, i) => Math.sin(i * 747) * 879,
);
function init() {
  renderer = new T.WebGLRenderer({
    antialias: false,
    powerPreference: "high-performance",
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  document.body.append(renderer.domElement);
  resize();
  window.addEventListener("resize", resize);
  scene.background = new T.Color(0x122830);
  scene.fog = new T.FogExp2(0x143238, 0.047);
  scene.add(new T.HemisphereLight(0xe2fbff, 0x8caead, 1.83));
  world = build(scene);
  people = neighbourhood(scene, world.faces, audio!.clink);
  compose = optics(renderer, camera);
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", rain);
  const lines = new T.LineSegments(
    geo,
    new T.LineBasicMaterial({
      color: 0xc4f4ff,
      opacity: 0.17,
      transparent: true,
      depthWrite: false,
    }),
  );
  lines.frustumCulled = false;
  scene.add(lines);
  steam = vapour(scene, world.vents);
  ready = true;
}
function weather() {
  const p = camera.position;
  for (let i = 0; i < rain.count / 2; i++) {
    const d = i < 90 ? world.drips[i % 6] : null;
    const x = d
      ? d.x + 0.012 * Math.sin(i)
      : p.x + ((((seeds[i * 2] + p.x * -1) % 14) + 21) % 14) - 7;
    const z = d ? d.z : p.z + ((((seeds[i * 2 + 1] - p.z) % 14) + 21) % 14) - 7;
    const y = d
      ? 2.4 - ((clock * 4 + i * 0.733) % 2.4)
      : p.y + 7 - ((clock * 9 + i * 3.735) % 10);
    const inBuilding =
      Math.abs(x) > 1.5 &&
      Math.abs(x) < 9.5 &&
      y < 15 &&
      Math.abs(z - Math.round(z / 12) * 12) < 4.5;
    const underDeck = Math.abs(z + 6) < 1 && y < 11.9;
    const underRoofLink =
      x > 1.5 && x < 9.5 && Math.abs(Math.abs(z) - 6) < 1.5 && y < 15;
    const hidden = !d && (inBuilding || underDeck || underRoofLink);
    rain.setXYZ(i * 2, x, y, z);
    rain.setXYZ(
      i * 2 + 1,
      x + (hidden || d ? 0 : 0.006),
      hidden ? y : y - (d ? 0.055 : 0.05 + (0.12 * (i % 7)) / 6),
      z,
    );
  }
  rain.needsUpdate = true;
  world.fan.rotation.y = clock * 3.24;
  steam.value = clock;
  world.mat.uniforms.time.value = clock;
}
export const pos = camera.position;
export let height = 0;
export function move(x: number, z: number) {
  if (Math.abs(z) > 18.21 || Math.abs(x) > 11.29) return;
  let level = 0;
  const landing = z >= -6.75 && z <= -5.25;
  if (x >= 9.83 && z <= 16) {
    if (z < -16.15 || (x < 10.05 && z > -12.4 && !landing)) return;
    level = stairHeight(z);
  } else if (height > 14.7 && x < 9.83) {
    if (x < 1.9 || Math.abs(z) > 16.1 || (x > 9.12 && z > -12.4)) return;
    if ([-12, -5, 4, 12].some((q) => Math.hypot(x - 4, z - q) < 1.63)) return;
    level = 15;
  } else if (x <= -10.64 && z <= 16 && (z >= -5 || height > 11.8)) {
    if (z < -6.75) return;
    level = stairHeight(z);
  } else if (height > 11.8 && height < 12.2) {
    if (!upperFloor(x, z)) return;
    level = 12;
  } else {
    if (people.blocked(x, z)) return;
    if (x < -10.22 && z >= -5 && z < 16) return;
    if (
      world.blocks.some(
        ([l, r, a, b]) =>
          x > l - 0.24 && x < r + 0.24 && z > a - 0.24 && z < b + 0.24,
      )
    )
      return;
  }
  if (Math.abs(level - height) > 0.15) return;
  height = level;
  pos.x = x;
  pos.z = z;
}
const axis = (a: string, b: string) =>
  Number(keys.has(a)) - Number(keys.has(b));
const forward = new T.Vector3();
let samples = 0,
  elapsed = 0;
function frame(now: number) {
  if (!active) return;
  const seconds = Math.max(0, (now - last) / 1000);
  const dt = Math.min(seconds, 0.07);
  last = now;
  clock += dt;
  const travel = new T.Vector3(axis("KeyD", "KeyA"), 0, axis("KeyS", "KeyW"))
    .normalize()
    .applyAxisAngle(new T.Vector3(0, 1, 0), camera.rotation.y)
    .multiplyScalar(
      dt * (keys.has("ShiftLeft") || keys.has("ShiftRight") ? 4.45 : 2.18),
    );
  const { x, z } = pos;
  for (let j = 0; j < 4; j++) {
    move(pos.x + travel.x / 4, pos.z);
    move(pos.x, pos.z + travel.z / 4);
  }
  const prev = Math.floor(stride);
  stride += Math.hypot(pos.x - x, pos.z - z) / 0.83;
  pos.y = height + 1.59 + 0.024 * Math.sin(stride * 6.28);
  const deck = height > 13.9;
  world.ground.visible = height < 6 || deck;
  world.ground.position.set(deck ? 5.5 : 0, deck ? 15.012 : 0, 0);
  world.ground.scale.set(deck ? 0.32 : 1, deck ? 0.82 : 1, 1);
  world.mat.uniforms.deck.value = Number(deck);
  beam.shadow.autoUpdate = beam.intensity > 0;
  scene.fog!.color.setHex(height > 10 ? 0x122830 : 0x143238);
  (scene.fog as T.FogExp2).density = 0.047 - height * 0.0012;
  audio?.update(
    pos,
    camera.getWorldDirection(forward),
    prev !== Math.floor(stride),
  );
  weather();
  people.update(camera, clock, dt, seconds);
  world.visibility(camera);
  compose(scene);
  samples++;
  elapsed += dt;
  if (samples === 24) {
    const mean = elapsed / samples;
    const target =
      mean > 0.036
        ? Math.max(0.65, scale - 0.1)
        : mean < 0.019
          ? Math.min(1, scale + 0.05)
          : scale;
    if (scale !== target) {
      scale = target;
      resize();
    }
    samples = elapsed = 0;
  }
  requestAnimationFrame(frame);
}
const fonts = document.fonts.load(
  '700 44px "Noto Sans TC"',
  "榮記雲吞麵家福安樓大押理髮茶餐廳中西藥房牙醫九龍城寨天台食牛腩魚蛋淨奶新華入口洗衣冰室店士多裁縫電器雀館下樓南記麻將茶水出口西梯多謝",
);
document.querySelector("#enter")!.addEventListener("click", async () => {
  if (loading) return;
  loading = true;
  entry.textContent = "Loading…";
  try {
    audio ??= ambience();
    if (!muted) audio.ctx.resume();
    else audio.ctx.suspend();
    document.body.requestPointerLock?.()?.catch(() => {});
    await fonts;
    if (!ready) init();
    await world.loaded;
    active = true;
    menu.hidden = true;
    hint.hidden = false;
    hint.textContent = document.pointerLockElement
      ? "Esc to pause"
      : "Drag to look  /  Esc to pause";
    setTimeout(() => (hint.hidden = true), 3600);
    last = performance.now();
    requestAnimationFrame(frame);
  } catch (err) {
    entry.textContent = "Retry";
    console.error(err);
  } finally {
    loading = false;
  }
});
