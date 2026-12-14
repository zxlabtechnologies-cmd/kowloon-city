import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Reflector } from "three/addons/objects/Reflector.js";
const V = T.Vector3,
  pi = Math.PI;
let seed = 1989;
export function rand() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
export function build(scene: T.Scene) {
  const blocks: number[][] = [],
    lamps: { p: T.Vector3; c: T.Color }[] = [],
    vents: T.Vector3[] = [],
    drips: T.Vector3[] = [];
  const batches = new Map<T.Material, T.BufferGeometry[]>();
  const loader = new T.TextureLoader();
  function texture(file: string, normal = false) {
    const map = loader.load("/" + file + ".jpg");
    map.wrapS = map.wrapT = T.RepeatWrapping;
    if (!normal) map.colorSpace = T.SRGBColorSpace;
    return map;
  }
  function surface(name?: string) {
    return new T.MeshPhongMaterial({
      vertexColors: true,
      specular: 0x333333,
      shininess: 21,
      ...(name
        ? {
            map: texture(name + "_diff"),
            normalMap: texture(name + "_nor_gl", true),
          }
        : {}),
    });
  }
  const stone = surface("cracked_concrete_wall"),
    plaster = surface("concrete_wall_004"),
    rust = surface("rusty_metal_02"),
    plain = surface(),
    lit = new T.MeshBasicMaterial({ vertexColors: true });
  type M = T.Material;
  function put(
    g: T.BufferGeometry,
    m: M,
    color: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    g.rotateX(rx);
    g.rotateY(ry);
    g.rotateZ(rz);
    g.translate(x, y, z);
    const c = new T.Color(color),
      a = g.attributes.position,
      colors = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) c.toArray(colors, i * 3);
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    if (!batches.has(m)) batches.set(m, []);
    batches.get(m)!.push(g);
  }
  function block(x: number, z: number, w: number, d: number) {
    blocks.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2]);
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c = 0xffffff,
    m: M = plain,
    solid = false,
    rx = 0,
    rz = 0,
  ) {
    if (solid) block(x, z, w, d);
    const n = (s: number) => Math.min(28, Math.ceil(s / (y > 6 ? 2 : 0.72)));
    const g = new T.BoxGeometry(w, h, d, n(w), n(h), n(d));
    if (m !== plain && m !== lit) {
      const a = g.attributes.uv;
      g.groups.forEach(({ start, count }, i) => {
        const k = g.index!.getX(start),
          indices = new Set<number>();
        indices.add(k);
        for (let j = start; j < start + count; j++)
          indices.add(g.index!.getX(j));
        for (const j of indices)
          a.setXY(
            j,
            (a.getX(j) * (i < 2 ? d : w)) / 3 + x,
            (a.getY(j) * (i === 2 || i === 3 ? d : h)) / 3 + z,
          );
      });
    }
    put(g, m, c, x, y, z, rx, 0, rz);
  }
  function cyl(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    c: number,
    m: M = plain,
    rx = 0,
    rz = 0,
    bottom = r,
  ) {
    put(
      new T.CylinderGeometry(
        r,
        bottom,
        h,
        r > 0.15 ? 20 : 8,
        Math.ceil(h / 1.5),
      ),
      m,
      c,
      x,
      y,
      z,
      rx,
      0,
      rz,
    );
  }
  function canvas(
    w: number,
    h: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
  ) {
    const el = document.createElement("canvas");
    el.width = w;
    el.height = h;
    paint(el.getContext("2d")!);
    const t = new T.CanvasTexture(el);
    t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  const halo = canvas(128, 128, (a) => {
    const g = a.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "white");
    g.addColorStop(0.25, "#ffffff50");
    g.addColorStop(1, "#ffffff00");
    a.fillStyle = g;
    a.fillRect(0, 0, 128, 128);
  });
  function lamp(
    x: number,
    y: number,
    z: number,
    c: number,
    power: number,
    size = 2,
  ) {
    lamps.push({ p: new V(x, y, z), c: new T.Color(c).multiplyScalar(power) });
    const s = new T.Sprite(
      new T.SpriteMaterial({
        map: halo,
        color: c,
        transparent: true,
        opacity: 0.53,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    s.position.set(x, y, z);
    s.scale.setScalar(size);
    scene.add(s);
  }
  const red = 0xff2914,
    teal = 0x56ffeb,
    amber = 0xff9944,
    black = 0x24211e;
  function sign(
    x: number,
    y: number,
    z: number,
    value: string,
    color: number,
    side = 0,
    scale = 0.58,
  ) {
    const w = side ? value.length * 128 : 128,
      h = side ? 128 : value.length * 128;
    const map = canvas(w, h, (a) => {
      a.fillStyle = "#210e0b";
      a.fillRect(0, 0, w, h);
      a.strokeStyle = "#" + color.toString(16).padStart(6, "0");
      a.shadowColor = a.strokeStyle;
      a.shadowBlur = 10;
      a.lineWidth = 4;
      a.strokeRect(6, 6, w - 12, h - 12);
      a.font = '700 101px "Noto Sans TC"';
      a.textAlign = "center";
      a.textBaseline = "middle";
      Array.from(value).forEach((v, i) => {
        for (let k = 0; k < 4; k++)
          a.strokeText(v, 64 + (side ? 128 * i : 0), 60 + (side ? 0 : 128 * i));
        a.fillStyle = "#fff0bc";
        a.fillText(v, 64 + (side ? 128 * i : 0), 60 + (side ? 0 : 128 * i));
      });
    });
    const width = (w * scale) / 128,
      height = (h * scale) / 128;
    box(
      x,
      y,
      z,
      side ? 0.11 : width + 0.06,
      height + 0.06,
      side ? width + 0.06 : 0.11,
      0x766659,
      rust,
    );
    for (const s of [-1, 1]) {
      const panel = new T.Mesh(
        new T.PlaneGeometry(width, height),
        new T.MeshBasicMaterial({ map }),
      );
      panel.position.set(
        x + (side ? s * 0.061 : 0),
        y,
        z + (side ? 0 : s * 0.061),
      );
      panel.rotation.y = side ? (s * pi) / 2 : s === 1 ? 0 : pi;
      scene.add(panel);
    }
    lamp(x - side * 0.15, y, z + 0.14, color, scale * 11, scale * 5);
  }
  function cable(
    x: number,
    y: number,
    z: number,
    X: number,
    Y: number,
    Z: number,
    sag: number,
  ) {
    const path = new T.CatmullRomCurve3([
      new V(x, y, z),
      new V((x + X) / 2, (y + Y) / 2 - sag, (z + Z) / 2 + 0.15),
      new V(X, Y, Z),
    ]);
    put(
      new T.TubeGeometry(path, 10, 0.008 + rand() * 0.018, 5, false),
      plain,
      0x161614,
      0,
      0,
      0,
    );
  }
  function windowBay(x: number, y: number, z: number, s: number) {
    const c = rand() < 0.35 ? (rand() < 0.5 ? 0xffb369 : 0x8ab5ac) : 0x122026;
    box(x, y, z, 0.14, 1.55, 2.3, c, lit);
    for (let i = -3; i <= 3; i++)
      box(x - s * 0.115, y, z + i * 0.38, 0.09, 1.65, 0.04, black);
    for (let i = -1; i <= 1; i++)
      box(x - s * 0.12, y + i * 0.79, z, 0.1, 0.065, 2.4, black);
    box(x - s * 0.18, y - 0.88, z, 0.5, 0.12, 2.6, 0xccccbb, plaster);
    if (rand() < 0.68) {
      box(x - s * 0.35, y - 0.49, z + 0.65, 0.57, 0.6, 0.86, 0xaba598);
      for (let j = -4; j <= 4; j++)
        box(
          x - s * 0.65,
          y - 0.49 + j * 0.05,
          z + 0.65,
          0.04,
          0.03,
          0.75,
          black,
        );
    }
  }
  function pipe(x: number, z: number, h: number) {
    cyl(x, h / 2, z, 0.09, h, 0xb8aea0, rust);
    for (let i = 0.28; i < h; i += 1.65) cyl(x, i, z, 0.114, 0.1, 0x69665d);
  }
  for (const s of [-1, 1]) {
    for (const z of [-12, 0, 12]) {
      const x = s * 5.5,
        H = s === 1 ? 15 : 18 + 3 * Math.floor(rand() * 3);
      box(x, (H + 3) / 2, z, 8, H - 3, 9, 0xd0cdc0, stone);
      box(x, 0.045, z, 8, 0.09, 9, 0xb3afa7, plaster);
      for (const e of [-1, 1]) {
        box(x, 1.5, z + e * 4.4, 8, 3, 0.2, 0xbbbba4, plaster, true);
        for (let i = 4; i < H; i += 3)
          box(x, i, z + e * 4.56, 8, 0.14, 0.22, 0x76726c, stone);
      }
      box(s * 9.37, 1.5, z, 0.25, 3, 9, 0xbbbbb1, stone, true);
      for (const f of [1.5, 9.5]) {
        for (let y = 4.55; y < H; y += 3)
          for (let j = -1; j <= 1; j++)
            windowBay(s * f, y, z + j * 2.94, f === 1.5 ? s : -s);
      }
      // Rain-stained street notices and utility boxes
      for (const e of [-1, 1]) {
        const Z = z + e * 4.52;
        for (let j = 0; j < 8; j++) {
          const X = s * (1.96 + j * 0.245),
            Y = 1.34 + rand() * 0.62;
          box(
            X,
            Y,
            Z,
            0.21,
            0.34,
            0.012,
            j % 3 ? 0xd0be94 : 0xb33921,
            plain,
            false,
            0,
            rand() * 0.17 - 0.08,
          );
          for (let k = 0; k < 6; k++)
            box(
              X,
              Y + 0.11 - k * 0.042,
              Z + e * 0.009,
              0.14 * rand() + 0.035,
              k ? 0.009 : 0.032,
              0.007,
              black,
            );
        }
        box(s * 4.8, 1.4, Z, 0.82, 1.04, 0.34, 0x777368, rust);
        for (let j = 0; j < 5; j++)
          cyl(s * (4.5 + j * 0.143), 2.39, Z + e * 0.19, 0.033, 1, black);
        for (let j = 0; j < 4; j++)
          cable(
            s * 1.43,
            2.69 + rand() * 0.33,
            Z,
            s * 9.42,
            3 + rand(),
            Z,
            0.38 + rand() * 0.26,
          );
      }
      for (const a of [-4.1, -1.46, 1.45, 4.1]) pipe(s * 1.36, z + a, H);
      for (let i = 0; i < 6; i++)
        cyl(
          s * (1.24 + i * 0.033),
          2.78 + i * 0.055,
          z,
          0.025,
          9,
          black,
          plain,
          pi / 2,
        );
      for (let y = 4; y < H; y += 3) {
        box(s * 1.45, y - 0.91, z, 0.38, 0.17, 9, 0x928f81, plaster);
        for (let i = 0; i < 4; i++)
          cable(
            s * 1.21,
            y,
            z - 4.5,
            s * 1.22,
            y + rand(),
            z + 4.5,
            0.8 + rand(),
          );
      }
      const shop = (s === 1 && z === 0) || (s === -1 && z === -12);
      const home = (s === -1 && z === 0) || (s === 1 && z === -12);
      box(s * 1.6, 1.5, z - 3, 0.22, 3, 3, 0x88867a, stone, true);
      for (let j = 0; j < 28; j++)
        box(s * 1.46, 0.06 + j * 0.1, z - 3, 0.08, 0.082, 2.86, 0x636868);
      box(s * 5.3, 1.5, z - 1.51, 7.6, 3, 0.18, 0xada586, plaster, true);
      if (shop) {
        sign(s * 1.47, 2.64, z + 1.3, "榮記雲吞麵家", amber, s, 0.46);
        for (let i = 0; i < 24; i++) {
          const shade = [0xb52b1b, 0xd8c5a1, 0x345074, 0xd8c5a1][i % 4];
          box(
            s * 1,
            2.65,
            z - 1.4 + i * 0.24,
            1.22,
            0.055,
            0.24,
            shade,
            plain,
            false,
            0,
            s * 0.32,
          );
          box(s * 0.43, 2.34, z - 1.4 + i * 0.24, 0.04, 0.23, 0.24, shade);
        }
        box(s * 2, 0.52, z + 0.5, 1, 1, 3.65, 0xa4a5a1, plaster, true);
        box(s * 2, 1.05, z + 0.5, 1.09, 0.08, 3.75, 0xcdc6ad);
        for (let j = 0; j < 3; j++) {
          cyl(s * 1.9, 1.29, z - 0.8 + j * 0.56, 0.25, 0.4, 0x998880);
          cyl(s * 1.9, 1.49, z - 0.8 + j * 0.56, 0.22, 0.02, black);
          vents.push(new V(s * 1.9, 1.5, z - 0.8 + j * 0.56));
        }
        for (let j = 0; j < 4; j++)
          for (let i = 0; i < 5; i++)
            cyl(
              s * 1.8,
              1.16 + i * 0.055,
              z + 0.82 + j * 0.35,
              0.15,
              0.13,
              0xfff9e3,
              plain,
              0,
              0,
              0.08,
            );
        for (let k = 0; k < 3; k++) {
          box(s * 4.7, 1 + k * 0.59, z - 1.21, 4, 0.065, 0.42, 0x704131);
          for (let j = 0; j < 16; j++)
            cyl(
              s * (2.9 + j * 0.235),
              1.2 + k * 0.59,
              z - 1.23,
              0.083,
              0.22 + rand() * 0.12,
              j % 3 ? 0x712713 : 0xd39840,
            );
        }
        for (const a of [5, 7.55]) {
          box(s * a, 0.55, z + 1.4, 1.12, 0.9, 1.12, 0x622b18, plain, true);
          box(s * a, 1, z + 1.4, 1.36, 0.09, 1.36, 0xd8c296);
          for (const b of [-1, 1]) {
            cyl(s * a, 0.48, z + 1.4 + b * 1.13, 0.29, 0.09, 0xb32616);
            cyl(s * a, 0.23, z + 1.4 + b * 1.13, 0.16, 0.46, black);
            block(s * a, z + 1.4 + b * 1.13, 0.47, 0.47);
          }
        }
        for (const a of [-0.92, 2.18]) {
          const X = s * 0.85,
            Z = z + a;
          cyl(X, 2.31, Z, 0.012, 0.46, black);
          put(
            new T.SphereGeometry(0.179, 16, 12).scale(1, 1.39, 1),
            lit,
            0xff3012,
            X,
            2.02,
            Z,
          );
          for (let j = -4; j <= 4; j++)
            cyl(
              X,
              2.02 + j * 0.05,
              Z,
              0.182 * Math.sqrt(1 - (j * j) / 25),
              0.009,
              0x851709,
              lit,
            );
          cyl(X, 1.76, Z, 0.078, 0.068, black);
          cyl(X, 1.66, Z, 0.026, 0.17, 0xdd3214);
          lamp(X - s * 0.16, 2.01, Z, red, 2.4, 1.82);
        }
        lamp(s * 2, 2.16, z + 0.42, amber, 9, 2.4);
        cyl(s * 2, 2.17, z + 0.42, 0.14, 0.23, 0xffedab, lit);
      } else if (home) {
        for (const a of [-0.34, 3.35])
          box(s * 1.61, 1.5, z + a, 0.25, 3, 2.35, 0x80918a, plaster, true);
        box(s * 1.6, 2.65, z + 1.5, 0.24, 0.7, 1.54, 0xadad9d, stone);
        sign(s * 1.44, 1.66, z + 3, "福安樓", teal, s, 0.27);
        box(s * 7.5, 0.35, z + 0.12, 3, 0.55, 2.1, 0x664329, plain, true);
        box(s * 7.5, 0.71, z + 0.12, 3, 0.25, 2.1, 0xe5dcbc);
        box(s * 7, 0.88, z + 0.12, 1.9, 0.15, 2.13, 0x397077);
        box(s * 8.57, 0.94, z + 0.12, 0.65, 0.22, 1.52, 0xffefdd);
        box(s * 4, 1.25, z - 0.82, 2, 2.5, 1, 0x784e37, plain, true);
        for (const a of [-0.12, 0.12])
          cyl(s * (4 + a), 1.25, z - 0.27, 0.03, 0.27, 0xf1bb68);
        box(s * 5, 0.44, z + 3.7, 2, 0.76, 1, 0x895834, plain, true);
        box(s * 5, 1.24, z + 3.7, 1.28, 0.89, 0.76, black);
        box(s * 5, 1.24, z + 3.29, 0.98, 0.68, 0.08, 0x578488, lit);
        lamp(s * 5, 1.3, z + 3, teal, 1);
      } else box(s * 1.63, 1.5, z + 1.4, 0.26, 3, 6, 0x94988f, stone, true);
      for (let i = 0; i < 2; i++) {
        const Y = 2.77,
          X = s * (3.7 + i * 4);
        box(X, Y, z + 1.5, 0.12, 0.09, 1.5, 0xeeffff, lit);
        lamp(X, Y - 0.23, z + 1.5, shop ? amber : teal, 4);
      }
      sign(
        s * 0.94,
        3.65,
        z + (s > 0 ? 2.7 : -1.4),
        s > 0
          ? ["大押", "雲吞麵", "理髮"][z / 12 + 1]
          : ["茶餐廳", "中西藥房", "牙醫"][z / 12 + 1],
        s > 0 ? red : teal,
      );
      for (let j = 0; j < 2; j++)
        box(
          s * 1.14,
          3 + j * 1.36,
          z + (s > 0 ? 2.7 : -1.4),
          0.89,
          0.06,
          0.07,
          black,
        );
      for (let i = 0; i < 3; i++) {
        box(
          s * 1.03,
          0.22 + i * 0.43,
          z - 3,
          0.56,
          0.41,
          0.83,
          i === 1 ? 0xa03216 : 0x415e4a,
          plain,
          true,
        );
        for (let j = 0; j < 5; j++)
          box(
            s * 0.74,
            0.1 + i * 0.43 + j * 0.064,
            z - 3,
            0.03,
            0.028,
            0.79,
            black,
          );
      }
      cyl(s * 1, 2.4, z - 2, 0.08, 0.83, 0xaf7545, rust, 0, pi / 2);
      drips.push(new V(s * 0.61, 2.4, z - 2));
    }
  }
  for (let z = -16; z < 17; z += 3) {
    for (const s of [-1, 1]) {
      box(s * 1.22, 0.021, z, 0.39, 0.055, 2.97, 0x858681, stone);
      for (let j = 0; j < 3; j++)
        cable(
          s * 1.28,
          2.86,
          z - 1.5,
          s * 1.28,
          2.91,
          z + 1.5,
          0.12 + rand() * 0.24,
        );
    }
    if (z % 2 === 0) {
      box(-0.43, 0.01, z, 0.4, 0.02, 0.7, 0x666664, rust);
      for (let j = 0; j < 10; j++)
        box(-0.43, 0.023, z - 0.29 + j * 0.065, 0.32, 0.01, 0.038, black);
    }
  }
  for (let j = -17; j <= 17; j += 4) {
    const y = 3.3 + rand();
    box(0, y, j, 1.14, 0.12, 0.25, black);
    box(0, y - 0.075, j, 1, 0.05, 0.13, 0xcdfff6, lit);
    lamp(0, y - 0.16, j, teal, 6, 3.4);
    for (let i = 0; i < 8; i++) {
      const Y = y + 0.9 + rand() * 2.3;
      cable(
        -1.5,
        Y,
        j + rand() * 2,
        1.5,
        Y + rand(),
        j - rand() * 2,
        0.3 + rand(),
      );
    }
    for (const s of [-1, 1]) {
      box(11.89 * s, 12, j, 0.4, 24, 4, 0x9c9a89, stone, true);
      pipe(s * 11.58, j, 24);
      for (let i = 1; i < 23; i += 3) windowBay(11.65 * s, i + 0.6, j, s);
      if (j % 8 === -1 || j % 8 === 7) lamp(s * 10.6, 2.4, j, teal, 4);
    }
  }
  for (const s of [-1, 1]) {
    box(0, 13, 19 * s, 24, 26, 0.6, 0xa79b88, plaster, true);
    for (let i = -11; i <= 11; i += 2) {
      pipe(i, 18.55 * s, 26);
      for (let y = 4; y < 26; y += 3) {
        box(
          i + 0.92,
          y,
          18.65 * s,
          1.47,
          1.77,
          0.14,
          rand() < 0.33 ? 0xbb9258 : 0x172226,
          lit,
        );
        box(i + 0.92, y, 18.52 * s, 0.055, 1.77, 0.13, black);
        box(i + 0.92, y - 0.9, 18.46 * s, 1.66, 0.13, 0.5, 0x8f8568, stone);
      }
    }
    sign(0, 2.9, s * 18.31, "九龍城寨", red, 0, 0.66);
    for (const z of [-18, -6, 6, 18]) {
      box(s * 5, 3.3, z, 1.6, 0.1, 0.17, 0xffedcd, lit);
      lamp(s * 5, 3.1, z, amber, 5);
      for (let j = 0; j < 5; j++)
        cable(s, 5 + rand(), z, 11.7 * s, 5 + rand(), z + rand(), rand() * 1.5);
    }
  }
  sign(9.95, 2.35, 16.55, "天台", amber, 0, 0.47);
  for (let i = 0; i < 84; i++) {
    const y = ((i + 1) * 15) / 84,
      z = 16 - (i + 0.5) / 3;
    box(10.57, y - 0.11, z, 2.14, 0.22, 0.34, 0xbbbbaa, stone);
    box(9.55, y + 0.43, z, 0.12, 1.3, 0.34, 0x636762, plaster);
    if (i % 14 === 0) lamp(11.25, y + 2, z, amber, 4);
  }
  box(10.58, 14.9, -14.25, 2.18, 0.2, 4.5, 0xbbbbaa, stone);
  for (const z of [-6, 6]) box(5.5, 14.87, z, 8, 0.26, 3, 0x999997, stone);
  for (const z of [-16.5, 16.5])
    box(5.5, 15.45, z, 8, 0.9, 0.2, 0xaaaa99, plaster);
  for (const x of [1.5, 9.5])
    box(
      x,
      15.45,
      x === 1.5 ? 0 : 2.25,
      0.19,
      0.9,
      x === 1.5 ? 33 : 28.5,
      0xa09f90,
      stone,
    );
  for (const z of [-12, -5, 4, 12]) {
    cyl(4, 16.6, z, 1.34, 3, 0xaa9385, rust);
    for (let i = 0; i < 6; i++) cyl(4, 15.35 + i * 0.52, z, 1.37, 0.07, black);
    cyl(4, 18.17, z, 0.45, 0.27, black, plain, 0, 0, 1.39);
    pipe(5.45, z, 18);
  }
  for (let i = 0; i < 54; i++) {
    const x = (rand() - 0.5) * 92,
      z = (i % 2 ? 1 : -1) * (27 + rand() * 23),
      h = 19 + rand() * 37;
    box(x, h / 2, z, 5, h, 6, 0x213340);
    for (let j = 20; j < h; j += 2.6)
      for (let k = -2; k <= 2; k++)
        if (rand() < 0.35)
          box(x + k, j, z - Math.sign(z) * 3, 0.56, 0.92, 0.09, 0xffbc69, lit);
  }
  // Store static irradiance at vertices and merge by surface.
  for (const [m, list] of batches) {
    const geo = mergeGeometries(list),
      { position: p, normal: n, color: c } = geo.attributes;
    if (m !== lit)
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i);
        let r = 0.104,
          g = 0.145,
          b = 0.17;
        for (const l of lamps) {
          const dx = l.p.x - x,
            dy = l.p.y - y,
            dz = l.p.z - z,
            d = dx * dx + dy * dy + dz * dz;
          if (d > 38) continue;
          const a =
            Math.max(0, dx * n.getX(i) + dy * n.getY(i) + dz * n.getZ(i)) /
            Math.sqrt(d + 0.01) /
            (1 + d);
          r += a * l.c.r;
          g += a * l.c.g;
          b += a * l.c.b;
        }
        const ao = y < 0.18 ? 0.26 : 1;
        c.setXYZ(i, c.getX(i) * r * ao, c.getY(i) * g * ao, c.getZ(i) * b * ao);
      }
    scene.add(new T.Mesh(geo, m));
  }
  batches.clear();
  const ground = new Reflector(new T.PlaneGeometry(25, 40), {
    textureWidth: 512,
    textureHeight: 288,
    multisample: 0,
  });
  ground.rotation.x = -pi / 2;
  const mat = ground.material as T.ShaderMaterial;
  mat.uniforms.grit = { value: texture("asphalt_02_nor_gl", true) };
  mat.uniforms.road = { value: texture("asphalt_02_diff") };
  mat.uniforms.time = { value: 0 };
  mat.vertexShader =
    "varying vec2 st;\n" +
    mat.vertexShader.replace("vUv =", "st=uv*vec2(8.,13.);vUv =");
  mat.fragmentShader =
    "varying vec2 st; uniform sampler2D grit,road;uniform float time;\n" +
    mat.fragmentShader.replace(
      "gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );",
      `
vec2 q=vUv.xy/vUv.w;
vec2 d=texture2D(grit,st).rg-.5;
float wet=smoothstep(.22,.7,texture2D(grit,st*.27).r);
q+=d*vec2(.034,.17)+.0016*sin(st*94.+time*4.);
vec3 col=texture2D(tDiffuse,q).rgb;
gl_FragColor=vec4(col*(.16+.53*wet)+texture2D(road,st).rgb*(.21+col),1.);`,
    );
  scene.add(ground);
  const glow = new T.PointLight(0xff230a, 6, 5);
  glow.position.set(0.42, 3.02, 3.19);
  scene.add(glow);
  const tube = new T.PointLight(teal, 4, 6);
  tube.position.set(-0.35, 2.65, 6.15);
  scene.add(tube);
  return { blocks, vents, drips, mat, halo, ground };
}
