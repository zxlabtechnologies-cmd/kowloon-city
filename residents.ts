import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const V = T.Vector3,
  pi = Math.PI,
  up = new V(0, 1, 0);
const fabric = new T.MeshPhongMaterial({
  vertexColors: true,
  specular: 0x0b0907,
  shininess: 18,
});
fabric.onBeforeCompile = (shader) => {
  shader.vertexShader =
    "varying vec3 weave;\n" +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nweave=position;",
    );
  shader.fragmentShader =
    "varying vec3 weave;\n" +
    shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
 float fold=weave.y*66.+sin(weave.x*19.+weave.z*10.)+1.9*sin(weave.z*35.);
 float thread=sin(weave.x*680.)*sin(weave.y*705.);
 diffuseColor.rgb*=.91+.046*thread+.06*sin(fold)-.08*pow(abs(sin(fold*.5)),9.);`,
    );
};
const globe = new T.SphereGeometry(1, 14, 10);

// Merge the trim, seams and accessories on each moving part into one draw.
export function part(parent: T.Object3D) {
  const pieces: T.BufferGeometry[] = [];
  function add(
    g: T.BufferGeometry,
    color: number,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    rz = 0,
  ) {
    g.rotateX(rx);
    g.rotateZ(rz);
    g.translate(x, y, z);
    const tint = new T.Color(color),
      a = g.attributes.position,
      colors = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) tint.toArray(colors, 3 * i);
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    pieces.push(g);
  }
  function oval(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    add(globe.clone().scale(w, h, d), c, x, y, z);
  }
  function tube(
    c: number,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    b = r,
    rx = 0,
    rz = 0,
  ) {
    add(new T.CylinderGeometry(r, b, h, 16), c, x, y, z, rx, rz);
  }
  function finish() {
    const mesh = new T.Mesh(mergeGeometries(pieces), fabric);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  return { add, oval, tube, finish };
}

type Role = "cook" | "player" | "diner" | "walker";
function group(parent: T.Object3D) {
  const g = new T.Group();
  parent.add(g);
  return g;
}

// The image only supplies albedo. The skull, jaw, cheeks and nose have depth.
function portrait(parent: T.Object3D, index: number, map: T.Texture) {
  const geo = new T.SphereGeometry(1, 64, 46);
  const p = geo.attributes.position,
    uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const bump = (w: number, h: number, cy: number, cx = 0) =>
      Math.exp(-(((Math.abs(x) - cx) / w) ** 2 + ((y - cy) / h) ** 2));
    const nose =
      0.023 * bump(0.16, 0.21, -0.19) + 0.009 * bump(0.124, 0.34, 0.03);
    const depth =
      z > 0
        ? z *
          (nose +
            0.009 * bump(0.36, 0.2, -0.5) -
            0.006 * bump(0.2, 0.12, 0.04, 0.38) +
            0.006 * bump(0.3, 0.2, -0.21, 0.48))
        : 0;
    p.setXYZ(
      i,
      0.09 * x * (1 + Math.min(0, y) * 0.22),
      0.126 * y,
      0.101 * z + depth,
    );
    uv.setXY(
      i,
      ((index % 2) + 0.5 + x * 0.36) / 2,
      (1 - Math.floor(index / 2) + 0.5 + y * 0.463) / 2,
    );
  }
  geo.computeVertexNormals();
  const face = new T.Mesh(
    geo,
    new T.MeshPhongMaterial({ map, specular: 0x130f0b }),
  );
  face.receiveShadow = true;
  parent.add(face);
}

function link(mesh: T.Mesh, a: T.Vector3, b: T.Vector3) {
  const delta = new V().subVectors(b, a);
  mesh.position.lerpVectors(a, b, 0.5);
  mesh.scale.y = delta.length();
  mesh.quaternion.setFromUnitVectors(up, delta.normalize());
}

export function person(
  scene: T.Scene,
  map: T.Texture,
  role: Role,
  id: number,
  shirt: number,
  phase: number,
) {
  const root = group(scene),
    body = group(root),
    head = group(body);
  const seated = role === "player" || role === "diner",
    cook = role === "cook",
    walk = role === "walker";
  const hair = id === 2 ? 0x463f3b : 0x1e1714,
    skin = 0xbd815c,
    pants = 0x28272a;
  const suit = part(body);
  const rings = [
    [0.153, -0.09],
    [0.181, -0.015],
    [0.187, 0.032],
    [0.171, 0.06],
    [0.178, 0.119],
    [0.172, 0.14],
    [0.202, 0.358],
    [0.213, 0.436],
    [0.194, 0.469],
    [0.091, 0.51],
    [0.066, 0.518],
  ];
  suit.add(
    new T.LatheGeometry(
      rings.map(([r, y]) => new T.Vector2(r, y)),
      24,
    ).scale(1, 1, 0.69),
    shirt,
  );
  suit.oval(pants, 0, -0.045, 0, 0.183, 0.111, 0.128);
  suit.tube(skin, 0, 0.526, 0.01, 0.061, 0.147, 0.07);
  suit.tube(shirt, 0, 0.502, 0, 0.084, 0.045, 0.11);
  if (cook) {
    const apron = id === 0 ? 0x362d28 : 0x732c27;
    suit.add(
      new T.CylinderGeometry(
        0.15,
        0.157,
        0.605,
        18,
        1,
        true,
        -1.26,
        2.52,
      ).scale(1, 1, 0.58),
      apron,
      0,
      0.08,
      0.059,
    );
    for (const s of [-1, 1])
      suit.add(
        new T.BoxGeometry(0.027, 0.162, 0.016),
        apron,
        0.092 * s,
        0.433,
        0.126,
        -0.32,
      );
    suit.add(new T.BoxGeometry(0.191, 0.093, 0.009), apron, 0, 0.131, 0.154);
    suit.add(new T.BoxGeometry(0.184, 0.006, 0.008), 0xaa9470, 0, 0.176, 0.16);
  } else {
    for (let j = 0; j < 5; j++)
      suit.oval(0xc8c4ae, 0, 0.14 + j * 0.074, 0.128, 0.007, 0.008, 0.005);
    for (const s of [-1, 1])
      suit.add(
        new T.BoxGeometry(0.079, 0.087, 0.018),
        shirt,
        s * 0.054,
        0.462,
        0.104,
        0.37,
        s * 0.4,
      );
  }
  suit.finish();
  head.position.set(0, 0.655, 0.032);
  portrait(head, id, map);
  const details = part(head);
  details.oval(hair, 0, 0.047, -0.034, 0.098, 0.096, 0.095);
  details.oval(hair, 0, -0.008, -0.062, 0.087, 0.094, 0.057);
  if (id === 1) details.oval(hair, 0, 0.022, -0.127, 0.059, 0.058, 0.053);
  for (const s of [-1, 1]) {
    details.oval(skin, s * 0.088, -0.017, 0.002, 0.016, 0.03, 0.017);
    details.oval(hair, s * 0.078, 0.042, 0.003, 0.016, 0.055, 0.052);
    if (id === 2) {
      details.add(
        new T.TorusGeometry(0.031, 0.002, 6, 20).scale(1, 0.79, 1),
        0x251b17,
        s * 0.038,
        0.021,
        0.104,
      );
      details.tube(
        0x251b17,
        s * 0.08,
        0.021,
        0.059,
        0.002,
        0.103,
        0.002,
        pi / 2,
      );
    }
  }
  if (id === 2)
    details.tube(0x271c16, 0, 0.021, 0.108, 0.002, 0.019, 0.002, 0, pi / 2);
  if (cook && id === 0) {
    details.tube(0xdfd3ba, 0, 0.104, -0.012, 0.095, 0.068, 0.106);
    details.oval(0xffedd2, 0, 0.136, -0.014, 0.096, 0.02, 0.096);
    details.tube(0x9f2d23, 0, 0.079, -0.012, 0.106, 0.008);
  }
  details.finish();
  const limbs = [-1, 1].map((s) => {
    const sleeve = part(body),
      fore = part(body),
      thigh = part(root),
      shin = part(root),
      shoe = part(root),
      hand = part(body);
    sleeve.tube(shirt, 0, 0, 0, 0.078, 1, 0.063);
    sleeve.oval(shirt, 0, 0.45, 0, 0.079, 0.208, 0.074);
    sleeve.tube(shirt, 0, -0.41, 0, 0.07, 0.161);
    fore.tube(skin, 0, 0, 0, 0.053, 1, 0.032);
    fore.oval(skin, 0, 0.46, 0, 0.054, 0.169, 0.052);
    hand.oval(skin, 0, 0, 0, 0.04, 0.038, 0.064);
    hand.oval(skin, -s * 0.034, 0.012, 0.012, 0.017, 0.021, 0.033);
    for (let j = 0; j < 4; j++)
      hand.oval(skin, s * (j - 1.5) * 0.016, -0.018, 0.043, 0.011, 0.02, 0.029);
    thigh.tube(pants, 0, 0, 0, 0.099, 1, 0.071);
    shin.tube(pants, 0, 0, 0, 0.071, 1, 0.061);
    shin.oval(pants, 0, 0.475, 0, 0.073, 0.16, 0.071);
    shoe.oval(0x191617, 0, 0.058, 0.05, 0.07, 0.055, 0.139);
    shoe.oval(0x383737, 0, 0.024, 0.055, 0.074, 0.024, 0.146);
    return {
      s,
      sleeve: sleeve.finish(),
      fore: fore.finish(),
      thigh: thigh.finish(),
      shin: shin.finish(),
      foot: shoe.finish(),
      hand: hand.finish(),
    };
  });
  const item = part(body);
  if (walk) {
    const color = id === 1 ? 0x9b231a : 0x263e53;
    item.tube(0x383331, 0, 0.475, 0, 0.009, 1.04);
    item.add(new T.ConeGeometry(0.518, 0.196, 12), color, 0, 0.842, 0);
    for (let i = 0; i < 12; i++) {
      const rib = new T.CylinderGeometry(0.004, 0.004, 0.551, 5);
      rib.rotateX(1.21);
      rib.translate(0, 0.842, 0.258);
      rib.rotateY((i * pi) / 6);
      item.add(rib, 0x181b20);
    }
    item.add(
      new T.CylinderGeometry(0.514, 0.514, 0.012, 12),
      0x181b20,
      0,
      0.743,
      0,
    );
  } else if (cook) {
    item.tube(0x765634, 0, -0.078, 0.052, 0.012, 0.36, 0.011, -0.61);
    item.oval(0xa6a096, 0, -0.22, 0.154, 0.062, 0.027, 0.062);
  } else if (role === "diner") {
    for (const n of [-1, 1])
      item.tube(0xd2ac69, n * 0.009, 0, 0.028, 0.004, 0.235, 0.003, 1.2);
  } else
    item.add(new T.BoxGeometry(0.05, 0.034, 0.07), 0xf4dfb8, 0, -0.044, 0.022);
  const prop = item.finish();
  const shade = new T.Mesh(
    new T.CircleGeometry(0.277, 20),
    new T.MeshBasicMaterial({
      color: 0x080403,
      transparent: true,
      opacity: 0.47,
      depthWrite: false,
    }),
  );
  shade.rotation.x = -pi / 2;
  shade.position.y = 0.012;
  root.add(shade);
  function pose(time: number, attention = 0, serve = 0, stride = 0) {
    const t = time + phase,
      cycle = Math.sin(t * 1.8),
      lift = 0.5 - 0.5 * Math.cos(t * 2.1);
    const hips = seated ? 0.605 : 0.926;
    body.position.y =
      hips + 0.005 * cycle + (walk ? 0.03 * Math.sin(stride) ** 2 : 0);
    body.rotation.x = walk
      ? 0.045
      : seated
        ? 0.171 + 0.032 * cycle
        : 0.09 + 0.16 * serve;
    head.rotation.x =
      (seated ? 0.23 : cook ? 0.31 : 0.03) + cycle * 0.046 - attention * 0.28;
    head.rotation.y = Math.sin(t * 0.79) * 0.24 * (1 - attention);
    for (const l of limbs) {
      const s = l.s;
      const swing = walk ? s * Math.sin(stride) : 0;
      const step = walk ? Math.max(0, s * Math.cos(stride)) : 0;
      const hip = new V(s * 0.103, body.position.y - 0.052, 0);
      const ankle = new V(
        s * 0.124,
        0.092 + 0.13 * step,
        seated ? 0.368 : 0.024 + 0.262 * swing,
      );
      const knee = new V(
        s * 0.13,
        seated ? 0.443 : 0.48 + 0.082 * step,
        seated ? 0.376 : 0.063 + 0.137 * swing + 0.134 * step,
      );
      l.foot.position.set(ankle.x, ankle.y - 0.092, ankle.z);
      link(l.thigh, knee, hip);
      link(l.shin, ankle, knee);
      const shoulder = new V(0.197 * s, 0.413, 0);
      const target = new V(s * 0.198, -0.164, 0.051 - 0.181 * swing);
      if (walk && s === 1) target.set(0.173, 0.278, 0.234);
      if (cook) {
        if (s === (id === 0 ? -1 : 1))
          target.set(
            s * 0.329 + 0.06 * cycle,
            0.661 + 0.046 * Math.sin(t * 3.6),
            0.535 + 0.04 * Math.cos(t * 1.8),
          );
        else
          target
            .set(s * 0.17, 0.169, 0.323 + 0.066 * lift)
            .lerp(new V(s * 0.089, 0.298, 0.594), serve);
      }
      if (role === "player")
        target.set(
          s * 0.145,
          0.441 + 0.061 * lift,
          0.305 + (s === 1 ? 0.295 * lift : 0),
        );
      if (role === "diner") {
        const eat = s === 1 ? lift : 0;
        target.set(
          s * (0.135 - eat * 0.087),
          0.551 + 0.04 * eat,
          0.535 - 0.275 * eat,
        );
      }
      const arm = target.clone().sub(shoulder);
      const reach = Math.min(0.64, arm.length());
      arm.normalize();
      target.copy(shoulder).addScaledVector(arm, reach);
      const bend = new V(s * 0.24, -1, -0.44);
      bend.addScaledVector(arm, -bend.dot(arm)).normalize();
      const elbow = shoulder
        .clone()
        .lerp(target, 0.5)
        .addScaledVector(bend, Math.sqrt(0.325 ** 2 - (reach * 0.5) ** 2));
      link(l.sleeve, elbow, shoulder);
      link(l.fore, target, elbow);
      l.hand.position.copy(target);
      if (s === (cook && id === 0 ? -1 : 1)) {
        prop.position.copy(target);
        if (role === "diner") prop.rotation.x = -1.23 * lift;
      }
    }
  }
  pose(0);
  return { root, pose };
}
