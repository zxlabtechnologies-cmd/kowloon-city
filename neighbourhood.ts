import * as T from "three";
import { part, person } from "./residents";
import { tables } from "./route";
const pi = Math.PI;
function dish(parent: T.Object3D, tea: boolean, sticks = true) {
  const p = part(parent);
  const white = 0xfff3d5;
  if (tea) {
    p.tube(white, 0, 0.011, 0, 0.108, 0.021, 0.079);
    p.tube(white, 0, 0.085, 0, 0.074, 0.148, 0.05);
    p.tube(0xae5d26, 0, 0.161, 0, 0.069, 0.003);
    p.add(new T.TorusGeometry(0.041, 0.009, 6, 14), white, 0.077, 0.093, 0);
    p.tube(0xb42d1c, 0, 0.09, 0, 0.065, 0.019);
  } else {
    p.tube(white, 0, 0.063, 0, 0.142, 0.126, 0.067);
    p.tube(0x223f79, 0, 0.105, 0, 0.134, 0.014, 0.125);
    p.tube(0xb46a21, 0, 0.128, 0, 0.132, 0.004);
    for (let i = 0; i < 12; i++)
      p.add(
        new T.TorusGeometry(0.063, 0.004, 5, 19),
        0xfcd383,
        0.044 * Math.cos(i),
        0.133,
        0.04 * Math.sin(i),
        pi / 2 + 0.095 * Math.sin(i),
      );
    for (let i = 0; i < 4; i++)
      p.oval(
        0xf8cd81,
        0.079 * Math.cos(i * 1.57),
        0.142,
        0.079 * Math.sin(i * 1.57),
        0.041,
        0.024,
        0.032,
      );
    for (let i = 0; i < 22; i++)
      p.oval(
        0x427636,
        0.097 * Math.sin(i * 3),
        0.155,
        0.076 * Math.sin(i * 2),
        0.009,
        0.006,
        0.007,
      );
    if (sticks)
      for (const x of [0.03, 0.048])
        p.tube(0x773e14, x, 0.209, 0.04, 0.004, 0.236, 0.002, 0.48);
  }
  return p.finish();
}
export function neighbourhood(
  scene: T.Scene,
  map: T.Texture,
  clink: (x: number, z: number, high: boolean) => void,
) {
  const prompt = document.createElement("div");
  prompt.id = "action";
  prompt.hidden = true;
  document.body.append(prompt);
  const cast: ReturnType<typeof person>[] = [];
  function add(
    role: Parameters<typeof person>[2],
    id: number,
    shirt: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
  ) {
    const actor = person(scene, map, role, id, shirt, cast.length * 1.26);
    actor.root.position.set(x, y, z);
    actor.root.rotation.y = yaw;
    cast.push(actor);
    return actor;
  }
  const shops = [1, -1].map((s, i) => {
    const z = -12 * i;
    const cook = add(
      "cook",
      i,
      i ? 0x8a9e88 : 0xe8d7c0,
      s * 2.696,
      0.099,
      z + 0.69,
      (-s * pi) / 2,
    );
    const serving = dish(scene, i === 1);
    serving.visible = false;
    if (i === 1) serving.rotation.y = pi / 2;
    const diner = add(
      "diner",
      i ? 3 : 2,
      i ? 0x80533b : 0x49677a,
      s * 5,
      0.1,
      z + 0.27,
      0,
    );

    dish(scene, false, false).position.set(s * 5, 1.05, z + 0.995);
    return {
      s,
      z,
      cook,
      diner,
      serving,
      name: i ? "Milk tea" : "Wonton noodles",
      anchor: new T.Vector3(s * 1.61, 1.31, z + 0.68),
      stage: "idle",
      elapsed: 0,
    };
  });
  const players = [2, 3, 1, 0].map((id, i) => {
    const [x, z] = tables[0],
      a = (i * pi) / 2;
    return add(
      "player",
      id,
      [0x796b4c, 0x456066, 0x994737, 0x9a9382][i],
      x + Math.cos(a) * 1.025,
      12.03,
      z + Math.sin(a) * 1.025,
      -pi / 2 - a,
    );
  });
  const walkers = [6, -6].map((z, i) => {
    const start = i ? 4.6 : -5.35;
    const actor = add(
      "walker",
      i ? 3 : 1,
      i ? 0x324754 : 0x997044,
      start,
      0.009,
      z,
      i ? -pi / 2 : pi / 2,
    );
    actor.root.scale.setScalar(i ? 1 : 0.953);
    return { actor, z, direction: i ? -1 : 1, stride: 0, wait: 0 };
  });
  let selected: (typeof shops)[number] | undefined;
  const direction = new T.Vector3(),
    offset = new T.Vector3();
  function show() {
    const shop = selected;
    prompt.hidden = !shop;
    if (!shop) return;
    const { stage, name } = shop;
    const text =
      stage === "idle"
        ? "Order " + name
        : stage === "cooking"
          ? "Preparing " + name + "…"
          : stage === "ready"
            ? shop.s === 1
              ? "Eat noodles"
              : "Drink milk tea"
            : "多謝  ·  Thank you";
    if (prompt.dataset.text === text) return;
    prompt.dataset.text = text;
    prompt.textContent = text;
    if (stage === "idle" || stage === "ready") {
      const key = document.createElement("kbd");
      key.textContent = "E";
      prompt.prepend(key);
    }
  }
  function interact() {
    const shop = selected;
    if (!shop) return;
    if (shop.stage === "idle") shop.stage = "cooking";
    else if (shop.stage === "ready") {
      shop.stage = "done";
    } else return;
    shop.elapsed = 0;
    clink(shop.anchor.x, shop.anchor.z, shop.stage === "cooking");
    show();
  }
  function update(camera: T.Camera, time: number, dt: number, elapsed: number) {
    const eye = camera.position;
    camera.getWorldDirection(direction);
    selected = undefined;
    for (const a of cast)
      a.root.visible =
        Math.abs(eye.y - a.root.position.y) < 7 &&
        eye.distanceToSquared(a.root.position) < 18 * 18;
    for (const shop of shops) {
      const { s, anchor, z, serving, cook } = shop;
      offset.subVectors(anchor, eye);
      const near =
        eye.y < 3 &&
        Math.abs(eye.x) < 1.54 &&
        offset.length() < 2.24 &&
        direction.dot(offset.normalize()) > 0.55;
      if (near) selected = shop;
      shop.elapsed += elapsed;
      const t = shop.elapsed;
      if (shop.stage === "cooking" && t >= 3.4) {
        shop.stage = "ready";
        clink(anchor.x, anchor.z, false);
      }
      if (shop.stage === "done" && t >= 2) shop.stage = "idle";
      const slide =
        shop.stage === "cooking" ? T.MathUtils.smoothstep(t, 2.25, 3.4) : 0;
      serving.visible =
        shop.stage === "ready" || (shop.stage === "cooking" && t > 2.25);
      serving.position.set(
        s *
          (shop.stage === "ready" || shop.stage === "done"
            ? 1.62
            : 2.41 - 0.79 * slide),
        1.094,
        z + 0.735,
      );
      if (shop.stage === "done" && t < 0.97 && near) {
        const u = T.MathUtils.smoothstep(t, 0, 0.71);
        serving.visible = true;
        serving.position.lerp(eye.clone().addScaledVector(direction, 0.39), u);
        serving.position.y +=
          0.1 * Math.sin(pi * u) -
          0.17 * u -
          0.28 * T.MathUtils.smoothstep(t, 0.71, 0.97);
      }
      const reach = shop.stage === "cooking" ? Math.sin(pi * slide) : 0;
      cook.root.position.z = z + 0.69 - 0.053 * reach;
      if (cook.root.visible)
        cook.pose(time, near && shop.stage !== "cooking" ? 1 : 0, reach);
    }
    show();
    for (const a of players) if (a.root.visible) a.pose(time * 0.72);
    for (const { diner } of shops) if (diner.root.visible) diner.pose(time);
    for (const w of walkers) {
      const { actor, z } = w,
        p = actor.root.position;
      const ahead = w.direction * (eye.x - p.x);
      const passing =
        eye.y < 3 && Math.abs(ahead) < 1.7 && Math.abs(eye.z - z) < 0.86;
      const lane = passing ? (eye.z < z ? 0.68 : -0.68) : 0;
      p.z += T.MathUtils.clamp(z + lane - p.z, -dt * 1.5, dt * 1.5);
      const yielding =
        passing &&
        ahead > -0.15 &&
        ahead < 0.86 &&
        Math.abs(eye.z - p.z) < 0.56;
      if (w.wait > 0) w.wait -= dt;
      else if (!yielding) {
        const step = dt * 1.04;
        p.x += step * w.direction;
        w.stride += step * 5.35;
        if (Math.abs(p.x) > 7.28) {
          w.direction *= -1;
          w.wait = 2.1;
        }
      }
      const turn = (w.direction * pi) / 2;
      actor.root.rotation.y += T.MathUtils.clamp(
        turn - actor.root.rotation.y,
        -dt * 3,
        dt * 3,
      );
      if (actor.root.visible) actor.pose(time, 0, 0, w.stride);
    }
  }
  return {
    update,
    interact,
    hide: () => {
      prompt.hidden = true;
    },
    blocked: (x: number, z: number) =>
      shops.some(
        (shop) => Math.hypot(x - shop.s * 2.696, z - shop.z - 0.69) < 0.423,
      ),
  };
}
