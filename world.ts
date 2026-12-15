import { stairHeight, tables } from "./route";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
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
  const batches = new Map<
    string,
    { material: T.Material; geos: T.BufferGeometry[]; region: string }
  >();
  const chunks: { box: T.Box3; mesh: T.Mesh; region: string }[] = [];
  const manager = new T.LoadingManager();
  const loaded = new Promise<void>((resolve) => {
    manager.onLoad = () => resolve();
  });
  const loader = new T.TextureLoader(manager);
  const faces = loader.load("/residents.png");
  faces.colorSpace = T.SRGBColorSpace;
  function texture(file: string, normal = false) {
    const map = loader.load("/" + file + ".jpg");
    map.anisotropy = 4;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    if (!normal) map.colorSpace = T.SRGBColorSpace;
    return map;
  }
  function surface(name?: string) {
    return new T.MeshPhongMaterial({
      vertexColors: true,
      specular: 0x242422,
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
    if (!g.index)
      g.setIndex(
        Array.from({ length: g.attributes.position.count }, (_, i) => i),
      );
    if (m === rust && g.type === "CylinderGeometry") {
      const uv = g.attributes.uv;
      const { radiusTop, height } = (g as T.CylinderGeometry).parameters;
      for (let i = 0; i < uv.count; i++)
        uv.setXY(
          i,
          uv.getX(i) * Math.min(2.3, 6 * radiusTop) + x,
          uv.getY(i) * height * 0.85 + z,
        );
    }
    g.rotateX(rx);
    g.rotateY(ry);
    g.rotateZ(rz);
    g.translate(x, y, z);
    const c = new T.Color(color),
      a = g.attributes.position,
      colors = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) c.toArray(colors, i * 3);
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    // Split small details by street block so unseen floors can be skipped.
    g.computeBoundingBox();
    const bounds = g.boundingBox!;
    const region =
      bounds.min.y > 14.7
        ? "roof"
        : bounds.min.y > 4.6
          ? "upper"
          : bounds.max.y < 3.16
            ? "street"
            : "shell";
    const detailed =
      m === plain ||
      m === lit ||
      m === rust ||
      m === furniture ||
      m === frontage;
    const cell = detailed ? Math.round((bounds.min.z + bounds.max.z) / 24) : 0;
    const key = m.id + "_" + region + "_" + cell;
    if (!batches.has(key)) batches.set(key, { material: m, geos: [], region });
    batches.get(key)!.geos.push(g);
  }
  const atlas = loader.load("/fronts.png");
  atlas.anisotropy = 8;
  atlas.colorSpace = T.SRGBColorSpace;
  const frontage = new T.MeshPhongMaterial({
    vertexColors: true,
    map: atlas,
    specular: 0x141414,
    shininess: 30,
  });
  const living = loader.load("/living.png");
  living.colorSpace = T.SRGBColorSpace;
  living.anisotropy = 8;
  const furniture = new T.MeshPhongMaterial({
    vertexColors: true,
    map: living,
    specular: 0x222222,
  });
  function facade(
    tile: number,
    x: number,
    z: number,
    angle: number,
    width = 2.98,
    h = 2.99,
    y = 1.5,
  ) {
    const surface = tile < 4 ? frontage : furniture;
    tile %= 4;
    const geo = new T.PlaneGeometry(width, h, y > 4 ? 2 : 9, y > 4 ? 2 : 9);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(
        i,
        0.012 + uv.getX(i) * 0.476 + (tile % 2) * 0.5,
        0.012 + uv.getY(i) * 0.476 + (tile < 2 ? 0.5 : 0),
      );
    put(geo, surface, 0xffffff, x, y, z, 0, angle);
  }
  function tileFloor(x: number, z: number) {
    const floor = new T.PlaneGeometry(7.62, 5.7, 32, 24);
    floor.rotateX(-pi / 2);
    const uv = floor.attributes.uv;
    for (let j = 0; j < uv.count; j++)
      uv.setXY(j, 0.008 + uv.getX(j) * 0.48, 0.009 + uv.getY(j) * 0.48);
    put(floor, furniture, 0xffffff, x, 0.099, z);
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
    const n = (s: number) =>
      m === lit || (Math.min(w, h, d) < 0.08 && y > 3)
        ? 1
        : Math.min(24, Math.ceil(s / (y > 6 ? 3 : 0.82)));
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
        r > 0.15 ? 20 : r < 0.045 ? 5 : 8,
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
  // Soft contact shadows beneath small objects and furnishings.
  const shadowMat = new T.MeshBasicMaterial({
    map: halo,
    color: 0x000000,
    transparent: true,
    depthWrite: false,
    opacity: 0.96,
    vertexColors: true,
  });
  function shadow(x: number, y: number, z: number, w: number, d: number) {
    put(
      new T.PlaneGeometry(w, d),
      shadowMat,
      0xffffff,
      x,
      y + 0.004,
      z,
      -pi / 2,
    );
  }
  const cloth = canvas(256, 256, (a) => {
    a.fillStyle = "#625547";
    a.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 256; k++) {
      a.fillStyle =
        k % 32 < 5 ? "#deb67988" : k % 64 < 18 ? "#ac362755" : "#331a1233";
      a.fillRect(k, 0, 1, 256);
      a.fillRect(0, k, 256, 1);
    }
  });
  const blanket = new T.MeshPhongMaterial({
    map: cloth,
    vertexColors: true,
    specular: 0x090907,
  });
  const steel = new T.MeshPhongMaterial({
    vertexColors: true,
    shininess: 68,
    specular: 0x999999,
  });
  steel.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
      vec3 r=reflect(-normalize(vViewPosition),normal);
      float streak=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
      float env=.14+.3*abs(r.y)+.5*pow(abs(sin(4.0*r.x+r.y)),12.);
      outgoingLight=outgoingLight*env+vec3(1.,.81,.53)*(.021+.25*pow(abs(cos(5.*r.x-1.)),52.)+.032*streak);
      #include <opaque_fragment>`,
    );
  };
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
        opacity: 0.29,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    s.position.set(x, y, z);
    s.scale.setScalar(size * 0.86);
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
    horizontal = Boolean(side),
  ) {
    const w = horizontal ? value.length * 128 : 128,
      h = horizontal ? 128 : value.length * 128;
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
          a.strokeText(
            v,
            64 + (horizontal ? 128 * i : 0),
            60 + (horizontal ? 0 : 128 * i),
          );
        a.fillStyle = "#fff0bc";
        a.fillText(
          v,
          64 + (horizontal ? 128 * i : 0),
          60 + (horizontal ? 0 : 128 * i),
        );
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
        new T.MeshBasicMaterial({ map, color: new T.Color(2.8, 1.75, 1.5) }),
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
      new T.TubeGeometry(
        path,
        y > 5 ? 5 : 8,
        0.008 + rand() * 0.018,
        y > 5 ? 3 : 4,
        false,
      ),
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
    if (rand() < 0.41)
      facade(7, x - s * 0.076, z, (-s * pi) / 2, 2.29, 1.55, y);
    for (let i = -3; i <= 3; i++)
      box(x - s * 0.115, y, z + i * 0.38, 0.09, 1.65, 0.04, black);
    for (let i = -1; i <= 1; i++)
      box(x - s * 0.12, y + i * 0.79, z, 0.1, 0.065, 2.4, black);
    box(x - s * 0.18, y - 0.88, z, 0.5, 0.12, 2.6, 0xccccbb, plaster);
    const pathLevel = x > 9 ? stairHeight(z) : 0;
    if (rand() < 0.68 && (y > pathLevel + 3 || y < pathLevel - 0.5)) {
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
    for (let i = 0.28; i < h; i += 1.65) {
      cyl(x, i, z, 0.114, 0.1, 0x887b70, rust);
      for (const k of [-1, 1]) cyl(x, i + k * 0.05, z, 0.117, 0.015, 0x403633);
    }
  }
  function plant(x: number, z: number, scale: number) {
    cyl(
      x,
      0.19 * scale,
      z,
      0.208 * scale,
      0.38 * scale,
      0x994525,
      plain,
      0,
      0,
      0.16 * scale,
    );
    cyl(x, 0.37 * scale, z, 0.223 * scale, 0.065 * scale, 0xa45b39);
    cyl(x, 0.406 * scale, z, 0.19 * scale, 0.02, 0x291b15);
    shadow(x, 0.015, z, 0.89, 0.89);
    for (let i = 0; i < 31; i++) {
      const angle = i * 2.4,
        h = (0.16 + rand() * 0.47) * scale,
        r = scale * (0.095 + rand() * 0.24);
      const leaf = new T.PlaneGeometry(0.107 * scale, h, 2, 6);
      const p = leaf.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const t = p.getY(j) / h + 0.5;
        p.setXYZ(
          j,
          p.getX(j) * Math.sin(t * pi),
          h * t * (1.9 - 1.37 * t),
          r * t + 0.019 * Math.abs(p.getX(j) / scale) * 20,
        );
      }
      leaf.computeVertexNormals();
      put(
        leaf,
        plain,
        [0x6b8e36, 0x354f25, 0x4a6932][i % 3],
        x,
        scale * 0.42,
        z,
        0,
        angle,
      );
    }
    block(x, z, 0.38 * scale, 0.38 * scale);
  }
  function refuse(x: number, z: number) {
    for (let i = 0; i < 3; i++) {
      const X = x + rand() * 0.24,
        Z = z + i * 0.41,
        r = 0.18 + rand() * 0.15;
      const body = new T.SphereGeometry(r, 13, 11);
      const p = body.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const m = 0.82 + rand() * 0.24;
        p.setXYZ(
          k,
          p.getX(k) * m,
          Math.max(-0.76 * r, p.getY(k)),
          p.getZ(k) * m,
        );
      }
      body.computeVertexNormals();
      put(body, plain, 0x232629, X, r * 0.79, Z);
      cyl(X, r * 1.93, Z, 0.068, 0.11, 0x181c21, plain, 0, 0.18, 0.014);
      shadow(X, 0.012, Z, r * 3, r * 3);
    }
    block(x + 0.12, z + 0.42, 0.5, 1.22);
  }
  for (const [x, z, h] of [
    [-1.04, 3.73, 1.55],
    [1.13, -11, 1.26],
    [-2.27, 4.94, 1.1],
    [5.81, -5.12, 1.66],
    [-5.2, -7, 1.26],
    [-8.9, 5, 2],
    [1.11, 11, 0.81],
  ])
    plant(x, z, h);
  for (const [x, z] of [
    [-10.91, -10.6],
    [-1.26, -15.88],
    [1.02, -2.5],
    [-10.44, -14],
    [-1.15, 9.9],
    [-7.72, 15.72],
  ])
    refuse(x, z);
  for (let j = 0; j < 104; j++) {
    const x = (rand() - 0.5) * 2,
      z = rand() * 33 - 16.5;
    put(
      new T.PlaneGeometry(0.015 + 0.11 * rand(), 0.022 + 0.12 * rand()),
      plain,
      [0xad996f, 0x643913, 0x9e4336, 0x727677][j % 4],
      x,
      0.007,
      z,
      -pi / 2,
      rand() * pi,
    );
  }
  for (const s of [-1, 1]) {
    for (const z of [-12, 0, 12]) {
      const x = s * 5.5,
        H = s === 1 ? 15 : 18 + 3 * Math.floor(rand() * 3);
      if (s === -1 && z === -12) {
        box(x, 7.5, z, 8, 9, 9, 0xd0cdc0, stone);
        box(x, (H + 15) / 2, z, 8, H - 15, 9, 0xd0cdc0, stone);
        for (const X of [-9.39, -1.61])
          box(X, 13.5, z, 0.22, 3, 9, 0xc5bdae, plaster);
        box(x, 13.5, -16.38, 8, 3, 0.24, 0x938c76, stone);
        for (const X of [-8, -3])
          box(X, 13.5, -7.62, 3, 3, 0.24, 0xa99f91, plaster);
      } else box(x, (H + 3) / 2, z, 8, H - 3, 9, 0xd0cdc0, stone);
      box(x, 0.045, z, 8, 0.09, 9, 0xb3afa7, plaster);
      for (const e of [-1, 1]) {
        box(x, 1.5, z + e * 4.4, 8, 3, 0.2, 0xbbbba4, plaster, true);
        for (let i = 4; i < H; i += 3)
          if (i !== 13 || s !== -1 || z !== -12 || e !== 1)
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
        const angle = e === 1 ? 0 : pi;
        facade(s * e > 0 ? (z === 0 ? 0 : 1) : 2, s * 2.89, Z, angle, 2.76);
        facade(z === 0 ? 1 : 0, s * 7.81, Z, angle, 3.31);
        for (let i = 0; i < 3; i++) {
          const X = s * (1.68 + i * 0.096);
          cyl(X, 1.47, Z + e * 0.069, 0.029, 2.94, 0x846953, rust);
          for (let k = 0; k < 3; k++)
            cyl(X, 0.35 + k * 1.15, Z + e * 0.069, 0.037, 0.072, 0x444442);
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
      facade(0, s * 1.478, z - 3, (-s * pi) / 2);
      for (let k = 0; k < 2; k++)
        facade(
          shop ? 3 : k ? 2 : 1,
          s * 9.228,
          z + 0.03 + k * 2.83,
          (-s * pi) / 2,
          2.8,
          2.86,
        );
      if (!shop && !home) {
        facade(2, s * 1.48, z, (-s * pi) / 2);
        facade(1, s * 1.48, z + 2.97, (-s * pi) / 2);
      }
      box(s * 5.3, 1.5, z - 1.51, 7.6, 3, 0.18, 0xada586, plaster, true);
      if (shop || home) tileFloor(s * 5.42, z + 1.45);
      if (shop) {
        sign(
          s * 1.47,
          2.64,
          z + 1.3,
          s > 0 ? "榮記雲吞麵家" : "新華茶餐廳",
          s > 0 ? amber : teal,
          s,
          0.46,
        );
        for (let i = 0; i < 24; i++) {
          const shade = (
            s > 0
              ? [0xb52b1b, 0xd8c5a1, 0x345074, 0xd8c5a1]
              : [0x57816d, 0x959369, 0x486e5e, 0xbbbd93]
          )[i % 4];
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
          if (s < 0 && j < 2) {
            // Tea boiler, brass tap, pressure dial and tins of evaporated milk.
            const X = -1.95,
              Z = z - 0.78;
            if (j === 0) {
              cyl(X, 1.419, Z, 0.235, 0.65, 0x898581, steel);
              for (const h of [1.12, 1.69, 1.743])
                cyl(X, h, Z, 0.249, 0.036, black);
              cyl(X, 1.794, Z, 0.06, 0.09, 0xb5a58d, steel, 0, 0, 0.257);
              cyl(X, 1.862, Z, 0.057, 0.065, black);
              cyl(
                X + 0.262,
                1.333,
                Z,
                0.023,
                0.174,
                0xad8857,
                plain,
                0,
                pi / 2,
              );
              cyl(X + 0.338, 1.302, Z, 0.025, 0.104, 0xbf8f56);
              box(X + 0.321, 1.377, Z, 0.048, 0.04, 0.126, 0xad2211);
              cyl(X + 0.228, 1.572, Z, 0.075, 0.061, black, plain, 0, pi / 2);
              cyl(
                X + 0.262,
                1.572,
                Z,
                0.061,
                0.012,
                0xf2debf,
                plain,
                0,
                pi / 2,
              );
              box(
                X + 0.271,
                1.585,
                Z - 0.012,
                0.007,
                0.052,
                0.006,
                black,
                plain,
                false,
                0.64,
              );
              vents.push(new V(X, 1.83, Z));
            } else
              for (let k = 0; k < 3; k++) {
                const x = -1.74 - 0.17 * k;
                for (let n = 0; n < 3 - k; n++) {
                  const y = 1.195 + 0.203 * n;
                  cyl(x, y, z - 0.255, 0.083, 0.202, 0xe1cc98);
                  cyl(x, y + 0.018, z - 0.255, 0.085, 0.082, 0xc63221);
                  for (const h of [-0.095, 0.095])
                    cyl(x, y + h, z - 0.255, 0.086, 0.012, 0x918b87, steel);
                }
              }
            continue;
          }
          cyl(s * 1.9, 1.29, z - 0.8 + j * 0.56, 0.25, 0.4, 0x998880, steel);
          cyl(s * 1.9, 1.49, z - 0.8 + j * 0.56, 0.22, 0.02, black);
          vents.push(new V(s * 1.9, 1.5, z - 0.8 + j * 0.56));
        }
        for (let j = 0; j < 4; j++) {
          const X = s * (1.78 + rand() * 0.1),
            Z = z + 1.063 + j * 0.33;
          shadow(X, 1.09, Z, 0.58, 0.55);
          for (let i = 0; i < [3, 6, 4, 2][j]; i++) {
            const y = 1.147 + i * 0.05;
            cyl(X, y, Z, 0.15, 0.11, 0xfff4dd, plain, 0, 0, 0.072);
            cyl(X, y + 0.038, Z, 0.139, 0.012, 0x193f72);
            cyl(X, y + 0.022, Z, 0.127, 0.005, 0x283578);
            cyl(X, y + 0.056, Z, 0.143, 0.002, 0x9f8367);
          }
        }
        for (let j = 0; j < 3; j++)
          shadow(s * 1.9, 1.09, z - 0.8 + j * 0.56, 1.07, 0.98);
        box(s * 1.486, 0.546, z + 0.5, 0.04, 0.95, 3.55, 0xb9a89a, rust);
        for (let j = 0; j < 9; j++)
          box(
            s * 1.46,
            0.546,
            z - 1.23 + j * 0.43,
            0.02,
            0.955,
            0.019,
            0x685342,
          );
        const prices = canvas(512, 512, (a) => {
          a.fillStyle = "#efe2b8";
          a.fillRect(0, 0, 512, 512);
          a.fillStyle = "#a12211";
          a.font = '700 66px "Noto Sans TC"';
          a.fillText("麵 食", 126, 84);
          a.strokeStyle = "#881900";
          a.lineWidth = 5;
          a.strokeRect(10, 10, 492, 492);
          a.fillStyle = "#321d16";
          a.font = '700 50px "Noto Sans TC"';
          ["雲吞麵", "牛腩麵", "魚蛋麵", "淨雲吞", "奶茶"].forEach(
            (label, i) => {
              a.fillText(label, 46, 161 + i * 76);
              a.fillText("$ " + [8, 9, 7, 8, 3][i], 353, 161 + i * 76);
            },
          );
        });
        const menu = new T.Mesh(
          new T.PlaneGeometry(0.53, 0.57),
          new T.MeshPhongMaterial({ map: prices }),
        );
        menu.rotation.y = (-s * pi) / 2;
        menu.position.set(s * 1.438, 0.621, z + 1.81);
        scene.add(menu);
        for (let i = 0; i < 2; i++)
          facade(3, s * (3.01 + i * 3), z - 1.405, 0, 3, 2.82);
        facade(2, s * 7.79, z - 1.405, 0, 2.53, 2.82);
        facade(2, s * 3.5, z + 4.289, pi);
        facade(7, s * 6.74, z + 4.286, pi, 3.06, 1.58, 1.89);
        for (let i = 0; i < 6; i++) {
          const X = s * (2.77 + i * 0.359);
          cyl(X, 2.31, z - 1.15, 0.012, 0.34, 0x7a7870);
          put(
            new T.SphereGeometry(0.096, 10, 8).scale(1, 1.29, 0.26),
            plain,
            0x9e9888,
            X,
            2.074,
            z - 1.15,
          );
        }
        for (const az of [-1.29, 2.32]) {
          cyl(s * 1.52, 1.71, z + az, 0.028, 1.33, 0xb5b2a6);
          box(s * 1.47, 0.53, z + az, 0.08, 1.05, 0.08, 0x39302e);
        }
        box(s * 1.51, 2.35, z + 0.51, 0.065, 0.056, 3.63, 0x504741);
        for (let i = 0; i < 3; i++) {
          if (s < 0 && i < 2) {
            // Keep the seeded layout of the other blocks stable.
            for (let n = 0; n < 34; n++) rand();
            continue;
          }
          const pz = z - 0.8 + i * 0.56;
          cyl(s * 1.9, 1.496, pz, 0.254, 0.036, 0xe0d9ca);
          cyl(s * 1.9, 1.516, pz, 0.237, 0.009, 0x4c2912);
          for (const d of [-1, 1])
            box(s * (1.9 + d * 0.268), 1.39, pz, 0.074, 0.049, 0.16, black);
          if (i !== 2)
            cyl(
              s * 1.9,
              1.59,
              pz,
              0.014,
              0.35,
              0x965f32,
              plain,
              0.39 - i * 0.34,
            );
          for (let k = 0; k < 17; k++)
            cyl(
              s * 1.9 + rand() * 0.27 - 0.135,
              1.524,
              pz + 0.26 * rand() - 0.13,
              0.019,
              0.009,
              k % 3 ? 0x749632 : 0xc89849,
            );
        }
        // Condiments and bamboo chopsticks
        function setting(x: number, y: number, z: number) {
          cyl(x, y + 0.088, z, 0.066, 0.176, 0xaa2516);
          for (let i = 0; i < 17; i++)
            cyl(
              x + rand() * 0.07 - 0.035,
              y + 0.21,
              z + rand() * 0.06 - 0.03,
              0.004,
              0.21 + rand() * 0.038,
              0xf4c48b,
              plain,
              rand() * 0.23 - 0.11,
              rand() * 0.19 - 0.1,
            );
          for (const e of [-1, 1]) {
            const X = x + 0.165 * e;
            cyl(X, y + 0.092, z, 0.051, 0.184, e > 0 ? 0x492719 : 0x9b240f);
            cyl(X, y + 0.194, z, 0.028, 0.047, 0xb82110);
            cyl(X, y + 0.12, z, 0.052, 0.054, 0xe5c98c);
          }
        }
        setting(s * 2.21, 1.1, z + 1.47);
        for (const a of [5, 7.55]) {
          setting(s * a, 1.05, z + 1.41);
          shadow(s * a, 0.1, z + 1.4, 3.2, 3.2);
          shadow(s * a, 1.045, z + 1.41, 0.8, 0.51);
          block(s * a, z + 1.4, 1.21, 1.21);
          for (const l of [-0.5, 0.5])
            for (const k of [-0.5, 0.5])
              cyl(s * a + l, 0.52, z + 1.4 + k, 0.035, 0.98, 0xa5a19a);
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
        lamp(s * 2, 2.16, z + 0.42, amber, s > 0 ? 4 : 9, 2.4);
        cyl(s * 2, 2.17, z + 0.42, 0.14, 0.23, 0xffedab, lit);
      } else if (home) {
        shadow(s * 7.43, 0.1, z + 0.15, 4.36, 3.46);
        facade(7, s * 7.42, z - 1.398, 0, 2.83, 1.49, 1.98);
        for (let j = -3; j <= 3; j++)
          box(s * 7.42 + 0.46 * j, 1.98, z - 1.355, 0.035, 1.59, 0.063, black);
        // Bedside cabinet and a pleated reading light.
        box(s * 8.61, 0.47, z + 1.94, 0.91, 0.78, 0.84, 0x886445, plain, true);
        for (let j = 0; j < 3; j++) {
          box(s * 8.14, 0.24 + j * 0.24, z + 1.94, 0.057, 0.21, 0.76, 0x8f6141);
          cyl(
            s * 8.082,
            0.24 + j * 0.24,
            z + 1.94,
            0.034,
            0.062,
            0xe0b985,
            plain,
            0,
            pi / 2,
          );
        }
        cyl(s * 8.62, 0.88, z + 1.94, 0.16, 0.05, 0x58351a);
        cyl(s * 8.62, 1.12, z + 1.94, 0.036, 0.48, 0xa37b44);
        cyl(s * 8.62, 1.4, z + 1.94, 0.16, 0.3, 0xffc477, lit, 0, 0, 0.28);
        lamp(s * 8.51, 1.31, z + 1.94, amber, 5, 1.32);
        for (let i = 0; i < 5; i++)
          box(
            s * 6.12,
            0.83 + 0.044 * i,
            z + 3.74,
            0.32,
            0.04,
            0.51,
            i % 2 ? 0x823624 : 0xb4ab8a,
          );
        facade(5, s * 4, z - 0.307, 0, 1.98, 2.43, 1.265);
        facade(4, s * 5, z + 3.298, pi, 1.26, 0.88, 1.24);
        facade(5, s * 5, z + 3.185, pi, 1.99, 0.68, 0.47);
        shadow(s * 5, 0.1, z + 3.61, 3.6, 2.6);
        facade(2, s * 1.474, z + 3.34, (-s * pi) / 2, 2.31);
        facade(0, s * 1.474, z - 0.34, (-s * pi) / 2, 2.31);
        facade(1, s * 7.68, z + 4.287, pi, 3.04);
        for (const side of [-1, 1]) {
          box(
            s * 1.53,
            1.17,
            z + 1.5 + side * 0.647,
            0.36,
            2.33,
            0.06,
            0x39322e,
          );
          for (let k = 0; k < 5; k++)
            cyl(
              s * 1.36,
              1.17,
              z + 1.5 + side * (0.67 + k * 0.05),
              0.017,
              2.34,
              0x929282,
            );
        }
        for (const a of [-0.34, 3.35])
          box(s * 1.61, 1.5, z + a, 0.25, 3, 2.35, 0x80918a, plaster, true);
        for (let i = 0; i < 3; i++) {
          const path = new T.TorusGeometry(0.26 + i * 0.025, 0.012, 5, 20);
          put(
            path,
            plain,
            0x131516,
            s * (1.33 - i * 0.018),
            2.27,
            z + 3.76,
            0,
            pi / 2,
          );
        }
        box(s * 1.6, 2.65, z + 1.5, 0.24, 0.7, 1.54, 0xadad9d, stone);
        sign(s * 1.44, 1.66, z + 3, "福安樓", teal, s, 0.27);
        box(s * 7.5, 0.35, z + 0.12, 3, 0.55, 2.1, 0x664329, plain, true);
        put(
          new RoundedBoxGeometry(3, 0.24, 2.1, 2, 0.085),
          plain,
          0xe5dcbc,
          s * 7.5,
          0.71,
          z + 0.12,
        );
        const duvet = new RoundedBoxGeometry(2.06, 0.25, 2.22, 6, 0.11);
        const verts = duvet.attributes.position;
        for (let k = 0; k < verts.count; k++) {
          const X = verts.getX(k),
            Z = verts.getZ(k);
          verts.setY(
            k,
            verts.getY(k) +
              0.034 * Math.sin(14 * X + Z * 5) +
              0.017 * Math.cos(22 * Z) -
              Math.pow(Math.abs(Z) * 0.9, 12) * 0.29,
          );
        }
        duvet.computeVertexNormals();
        put(duvet, blanket, 0xffefe7, s * 6.98, 0.89, z + 0.12);
        for (const dz of [-0.48, 0.5])
          put(
            new RoundedBoxGeometry(0.67, 0.21, 0.89, 3, 0.102),
            plain,
            0xeae0ca,
            s * 8.57,
            0.941,
            z + 0.12 + dz,
            0,
            0.07,
            0.075,
          );
        box(s * 4, 1.25, z - 0.82, 2, 2.5, 1, 0x784e37, plain, true);
        for (const a of [-0.12, 0.12])
          cyl(s * (4 + a), 1.25, z - 0.27, 0.03, 0.27, 0xf1bb68);
        box(s * 5, 0.44, z + 3.7, 2, 0.76, 1, 0x895834, plain, true);
        box(s * 5, 1.24, z + 3.7, 1.28, 0.89, 0.76, black);
        for (const k of [-1, 1])
          cyl(
            s * 5 + k * 0.22,
            1.91,
            z + 3.69,
            0.008,
            0.64,
            0x585858,
            plain,
            0,
            k * -0.67,
          );
        lamp(s * 5, 1.3, z + 3, teal, 0.46, 0.77);
      } else box(s * 1.63, 1.5, z + 1.4, 0.26, 3, 6, 0x94988f, stone, true);
      for (let i = 0; i < 2; i++) {
        const Y = 2.77,
          X = s * (3.7 + i * 4);
        box(X, Y, z + 1.5, 0.12, 0.09, 1.5, 0xeeffff, lit);
        lamp(X, Y - 0.23, z + 1.5, shop ? amber : teal, 4);
      }
      sign(
        s * 0.69,
        3.84,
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
      // Stagger stacks of vented delivery crates along the shutters.
      const pile = z - 3 + (s > 0 ? 0.37 : -0.39);
      for (let i = 0; i < (s === 1 ? 2 : 3); i++) {
        box(
          s * 1.03,
          0.22 + i * 0.43,
          pile,
          0.56,
          0.41,
          0.83,
          i === 1 ? 0xa03216 : 0x415e4a,
          plain,
          true,
        );
        for (const side of [-1, 1]) {
          for (let k = 0; k < 5; k++)
            box(
              s * 1.03,
              0.115 + i * 0.43 + k * 0.058,
              pile + side * 0.422,
              0.48,
              0.034,
              0.015,
              black,
            );
          for (let k = 0; k < 4; k++)
            box(
              s * 1.03 + k * 0.148 - 0.224,
              0.222 + i * 0.43,
              pile + side * 0.437,
              0.018,
              0.38,
              0.015,
              0x87745a,
            );
        }
        for (let k = 0; k < 6; k++)
          box(
            s * 0.709,
            0.22 + i * 0.43,
            pile + k * 0.131 - 0.33,
            0.024,
            0.388,
            0.024,
            0x625442,
          );
        for (let j = 0; j < 5; j++)
          box(
            s * 0.74,
            0.1 + i * 0.43 + j * 0.064,
            pile,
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
  for (let k = 0; k < 5; k++) {
    const x = -1.26 + 0.057 * k;
    cable(x, 2.88, 4.5, x, 2.53, 1.96, 0.24 + rand() * 0.15);
    cable(x, 2.53, 1.96, x, 3.11, -1.5, 0.19 + rand() * 0.24);
  }
  for (let j = -17; j <= 17; j += 4) {
    const y = 3.18 + rand() * 0.78;
    box(-0.14, y, j, 1.14, 0.12, 0.25, black);
    box(-0.14, y - 0.075, j, 1, 0.05, 0.13, 0xcdfff6, lit);
    lamp(0, y - 0.16, j, teal, 4, 2.78);
    for (const k of [-1, 1])
      cyl(0.44 * k - 0.14, y + 0.48, j, 0.009, 0.94, black);
    for (let k = 0; k < 7; k++) {
      const Y = (j === 3 ? 4.75 : 3.73) + rand() * 0.28;
      cable(
        -1.48,
        Y,
        j + 0.84,
        1.49,
        Y + 0.56,
        j + rand(),
        0.59 + rand() * 0.29,
      );
    }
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
      const H = s === 1 ? 14.4 : 21;
      box(11.89 * s, H / 2, j, 0.4, H, 4, 0x9c9a89, stone, true);
      pipe(s * 11.58, j, H);
      for (let i = 1; i < H - 1; i += 3)
        if (s > 0 || j < -7 || i > stairHeight(j) + 2.6)
          windowBay(11.65 * s, i + 0.6, j, s);
      if (j % 8 === -1 || j % 8 === 7) lamp(s * 10.6, 2.4, j, teal, 4);
    }
  }
  for (const s of [-1, 1]) {
    box(0, 7.43, 19 * s, 24, 14.86, 0.6, 0xa79b88, plaster, true);
    for (let i = -11; i <= 11; i += 2) {
      pipe(i, 18.55 * s, 14.94);
      for (let y = 4; y < 15; y += 3) {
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
  // A public stair from the south lane. Gate the passages underneath.
  for (const z of [-6, 6]) {
    box(9.48, 1.51, z, 0.12, 3.03, 2.99, 0x746f67, stone, true);
    facade(z > 0 ? 1 : 0, 9.408, z, -pi / 2, 2.96);
  }
  sign(9.88, 2.51, 16.55, "天台", amber, 0, 0.42);
  sign(5.54, 2.56, 16.78, "天台入口", teal, -1, 0.33);
  // Separate runs leave a level landing across both stairways.
  for (const [x, start, end] of [
    [9.82, 16, -5],
    [9.82, -7, -12],
    [-10.43, 16, -5],
  ]) {
    const dy = stairHeight(end) - stairHeight(start);
    cyl(
      x,
      1.06 + stairHeight(start) + dy / 2,
      (start + end) / 2,
      0.044,
      Math.hypot(dy, start - end),
      0xbd915f,
      rust,
      Math.atan2(end - start, dy),
    );
    for (let i = start; i >= end; i--)
      cyl(x, stairHeight(i) + 0.52, i, 0.027, 1.1, 0x927c61);
  }
  for (const [x, z] of [
    [-9.64, -12],
    [-9.64, 0],
    [-9.64, 12],
  ]) {
    facade(2, x, z - 2.6, -pi / 2, 2.8);
    facade(1, x, z + 1.2, -pi / 2, 2.91);
    if (z !== 0)
      sign(
        -10.12,
        3.25,
        z - 1,
        z > 0 ? "洗衣" : "冰室",
        z > 0 ? teal : red,
        0,
        0.39,
      );
    cyl(-9.77, 2.69, z, 0.066, 8.94, 0x988779, rust, pi / 2);
    for (const k of [-2.9, 0, 2.9])
      cyl(-9.77, 2.69, z + k, 0.082, 0.12, black, plain, pi / 2);
  }
  for (const x of [-8, -4, 4, 8]) {
    for (const s of [-1, 1])
      facade(x * s > 0 ? 0 : 1, x, s * 18.68, s > 0 ? pi : 0, 3.85);
  }
  // Vary each cross lane with suspended laundry, small businesses and address plates.
  for (const [x, z, text] of [
    [-6, -6, "理髮店"],
    [6, 6, "士多"],
    [-6, 6, "裁縫"],
    [6, -6, "電器"],
  ] as const) {
    sign(x, 2.66, z - 0.96, text, z * x > 0 ? red : amber, 0, 0.33);
    for (const e of [-1, 1])
      box(x, 2.66 + e * 0.29, z - 1.17, 0.051, 0.06, 0.73, black);
    for (let k = 0; k < 3; k++) {
      const X = x + (k - 1) * 0.69;
      cable(X, 4.35, z - 1.43, X, 4.25, z + 1.43, 0.23);
      const clothY = 4.1;
      const towel = new T.PlaneGeometry(0.52, 0.76, 12, 10);
      const p = towel.attributes.position;
      for (let j = 0; j < p.count; j++)
        p.setZ(
          j,
          0.032 * Math.sin(p.getX(j) * 36) + 0.04 * Math.sin(9 * p.getY(j)),
        );
      towel.computeVertexNormals();
      put(
        towel,
        k === 1 ? blanket : plain,
        [0x55647b, 0xc4a687, 0xb6a190][k],
        X,
        clothY - 0.37,
        z + 0.08 + k * 0.21,
        0,
        pi / 2,
      );
    }
  }
  for (const side of [-1, 1]) {
    for (const z of [-6, 6]) {
      cyl(side * 5, 3.426, z, 0.056, 2.95, black, plain, pi / 2);
      for (const d of [-0.63, 0.63])
        box(side * 5 + d, 3.38, z, 0.035, 0.13, 0.1, black);
    }
  }
  for (let i = 0; i < 84; i++) {
    const step = i < 66 ? 21 / 66 : 5 / 18;
    const z = i < 66 ? 16 - (i + 0.5) * step : -7 - (i - 66 + 0.5) * step;
    const y = stairHeight(z - step / 2);
    box(10.57, y - 0.105, z, 2.14, 0.21, step + 0.006, 0xbab4a7, stone);
    box(9.55, y + 0.43, z, 0.12, 1.3, step + 0.005, 0x636762, plaster);
    if (i < 66) {
      box(-11.02, y - 0.11, z, 1.24, 0.22, step + 0.005, 0x847c72, plaster);
      box(-11.02, y + 0.007, z + step * 0.44, 1.22, 0.015, 0.036, 0xba923a);
      if (i % 12 === 0) {
        box(-11.47, y + 1.92, z, 0.18, 0.42, 0.17, 0xa5fffa, lit);
        lamp(-11.28, y + 1.94, z, teal, 3);
      }
    }
    if (i % 14 === 0) {
      lamp(11.25, y + 2, z, amber, 4);
      box(11.47, y + 2.02, z, 0.2, 0.47, 0.23, black);
      cyl(11.32, y + 2, z, 0.068, 0.346, 0xffdd91, lit);
      for (const k of [-1, 1])
        cyl(11.32, y + 2 + 0.18 * k, z, 0.088, 0.062, black);
    }
  }
  const fan = new T.Group();
  fan.position.set(-5.5, 14.53, -11.8);
  scene.add(fan);
  function upperPassage() {
    cyl(-5.5, 14.8, -11.8, 0.026, 0.48, 0xe2d7c1);
    cyl(-5.5, 14.52, -11.8, 0.156, 0.18, 0xa49980);
    cyl(-5.5, 14.416, -11.8, 0.11, 0.05, 0x4c4434);
    const blade = new RoundedBoxGeometry(0.89, 0.032, 0.17, 1, 0.015);
    blade.rotateX(0.14);
    blade.translate(0.517, 0, 0);
    const enamel = new T.MeshPhongMaterial({ color: 0x978f79 });
    for (let j = 0; j < 3; j++) {
      const mesh = new T.Mesh(blade, enamel);
      mesh.rotation.y = (j * 2 * pi) / 3;
      fan.add(mesh);
    }
    const calendar = canvas(448, 470, (a) => {
      a.fillStyle = "#e5d5ab";
      a.fillRect(0, 0, 448, 470);
      a.fillStyle = "#9f2615";
      a.fillRect(0, 0, 448, 97);
      a.fillStyle = "#fff4cd";
      a.font = "bold 53px serif";
      a.textAlign = "center";
      a.fillText("1989  /  09", 224, 66);
      a.font = "bold 35px serif";
      for (let day = 1; day <= 30; day++) {
        const k = day + 4;
        a.fillStyle = k % 7 === 0 ? "#af1c11" : "#302317";
        a.fillText(
          String(day),
          38 + (k % 7) * 62,
          158 + Math.floor(k / 7) * 69,
        );
      }
    });
    const paper = new T.Mesh(
      new T.PlaneGeometry(0.79, 0.83),
      new T.MeshPhongMaterial({ map: calendar }),
    );
    paper.position.set(-5.5, 13.61, -16.219);
    scene.add(paper);
    box(-5.5, 14.04, -16.21, 0.84, 0.036, 0.035, black);
    lamp(-5.5, 14.22, -15.69, amber, 1.65, 0.43);

    // Box numbers and folded envelopes on the wall beside the east stair.
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 3; j++) {
        const x = 4.63 + 0.37 * i,
          y = 13.17 + 0.31 * j;
        box(x, y, -4.67, 0.35, 0.29, 0.31, 0x7a694c, rust);
        box(x, y + 0.063, -4.832, 0.276, 0.042, 0.014, black);
        box(x - 0.04, y - 0.051, -4.832, 0.146, 0.05, 0.012, 0xdfd2a6);
        if ((i + 3 * j) % 4 === 0)
          box(
            x,
            y + 0.037,
            -4.88,
            0.242,
            0.008,
            0.132,
            0xcaa878,
            plain,
            false,
            -0.37,
          );
        cyl(
          x + 0.104,
          y - 0.054,
          -4.851,
          0.021,
          0.041,
          0xe5cb83,
          plain,
          pi / 2,
        );
      }
    facade(7, 7.7, -7.481, 0, 2.85, 2.24, 13.52);
    facade(2, 3.04, -7.481, 0, 3, 2.86, 13.49);
    facade(1, 2.9, -4.52, pi, 2.68, 2.87, 13.46);
    sign(4.69, 13.62, -7.21, "麻將", red, 1, 0.41, false);
    for (const y of [13.31, 13.93])
      box(4.69, y, -7.32, 0.048, 0.042, 0.41, black);
    sign(8.36, 13.52, -4.76, "下樓", amber, 1, 0.36, false);
    for (const z of [-7.28, -4.72])
      for (let j = 0; j < 3; j++)
        cyl(5.51, 14.12 + j * 0.124, z, 0.045, 7.98, 0x8b7253, rust, 0, pi / 2);
    for (const x of [-7.95, -3.11]) {
      cyl(x, 14.41, -7.07, 0.014, 0.92, black);
      put(
        new T.SphereGeometry(0.21, 16, 12).scale(1, 1.4, 1),
        lit,
        0xff3012,
        x,
        13.86,
        -7.07,
      );
      for (let j = -4; j <= 4; j++)
        cyl(
          x,
          13.86 + j * 0.06,
          -7.07,
          0.213 * Math.sqrt(1 - (j * j) / 25),
          0.012,
          0x8e1c08,
          lit,
        );
      cyl(x, 13.49, -7.07, 0.037, 0.21, 0xba2111);
      lamp(x, 13.86, -6.84, red, 3, 1.7);
    }

    box(0, 11.89, -6, 23.28, 0.22, 2, 0x9f907a, stone);
    for (let i = -22; i <= 22; i++) {
      box(
        i * 0.5,
        12.013,
        -6,
        0.486,
        0.026,
        1.99,
        i % 3 ? 0x84654b : 0x927b62,
        rust,
      );
      for (const e of [-1, 1])
        cyl(i * 0.5, 12.03, -6 + e * 0.79, 0.029, 0.018, black);
    }
    for (const z of [-7, -5]) {
      box(0, 11.73, z, 23.22, 0.24, 0.13, 0x8a6a47, rust);
      for (let x = -11; x <= 9; x++) {
        if ((z === -7 && (x === -6 || x === -5)) || (z === -5 && x < -10))
          continue;
        cyl(x, 12.55, z, 0.033, 1.14, 0x827661, rust);
      }
      const spans =
        z === -5
          ? [[-10.43, 9.72]]
          : [
              [-11.6, -6.5],
              [-4.5, 9.72],
            ];
      for (const [a, b] of spans)
        for (let i = 0; i < 4; i++)
          cyl(
            (a + b) / 2,
            12.21 + i * 0.3,
            z,
            i === 3 ? 0.048 : 0.016,
            b - a,
            0x9a8568,
            rust,
            0,
            pi / 2,
          );
    }
    for (const x of [-8.9, -3.4, 3.4, 8.9]) {
      for (const z of [-7, -5]) cyl(x, 13.37, z, 0.044, 2.8, 0x958570, rust);
      cyl(x, 14.74, -6, 0.044, 2.15, 0xa79277, rust, pi / 2);
      box(x, 14.62, -6, 0.15, 0.11, 1.38, black);
      box(x, 14.54, -6, 0.105, 0.06, 1.26, 0xcafffa, lit);
      lamp(x, 14.35, -6, teal, 5, 2.2);
      if (x < 8)
        for (let j = 0; j < 3; j++)
          cable(
            x,
            14.78,
            -5.1 + j * 0.1,
            x === -8.9 ? -3.4 : x === -3.4 ? 3.4 : 8.9,
            14.78,
            -5.1 + j * 0.1,
            0.27 + rand() * 0.38,
          );
    }
    sign(-10.95, 2.51, 16.39, "西梯", teal, 0, 0.39);
    sign(-8.92, 13.42, -6.8, "雀館", red, 0, 0.45);
    sign(-5.5, 14.5, -7.36, "南記麻將", amber, 0, 0.19);
    for (const x of [-6.53, -4.47]) {
      box(x, 13.33, -7.42, 0.13, 2.68, 0.3, 0x66331a);
      for (let i = 0; i < 5; i++)
        cyl(
          x + (x < -5.5 ? -1 : 1) * i * 0.066,
          13.32,
          -7.38,
          0.021,
          2.67,
          0x675e4e,
        );
    }
    box(-5.5, 14.83, -7.53, 2.06, 0.34, 0.26, 0x48231a);
    for (const x of [-7.97, -3.03])
      facade(x < -5 ? 2 : 7, x, -7.487, 0, 2.91, 2.94, 13.5);
    for (const x of [-8, -5.5, -3])
      facade(x === -8 ? 3 : x === -5.5 ? 2 : 1, x, -16.24, 0, 2.49, 2.94, 13.5);
    for (const e of [-1, 1])
      for (const z of [-9.25, -12, -14.75]) {
        facade(
          z === -12 ? 2 : 7,
          -5.5 + e * 3.762,
          z,
          (-e * pi) / 2,
          2.74,
          2.24,
          13.69,
        );
        box(-5.5 + e * 3.72, 12.35, z, 0.1, 0.68, 2.75, 0x6b4536);
      }
    for (const z of [-9.85, -14.14]) {
      const floor = new T.PlaneGeometry(7.64, 4.29, 18, 12);
      const uv = floor.attributes.uv;
      for (let i = 0; i < uv.count; i++)
        uv.setXY(i, 0.01 + 0.48 * uv.getX(i), 0.01 + 0.48 * uv.getY(i));
      put(floor, furniture, 0xc7af94, -5.5, 12.025, z, -pi / 2);
    }
    box(-7.72, 12.49, -15.9, 2.87, 0.89, 0.54, 0x735033);
    box(-7.72, 12.97, -15.9, 2.94, 0.08, 0.63, 0xc8ae88);
    for (let j = 0; j < 8; j++)
      cyl(
        -8.82 + j * 0.31,
        13.13,
        -15.85,
        0.079,
        0.24,
        j % 3 ? 0xc6b996 : 0xa42318,
      );
    lamp(-7.6, 14.32, -15.53, amber, 4);
    for (const [x, z] of tables) {
      shadow(x, 12.026, z, 3.2, 3.2);
      box(x, 12.82, z, 1.32, 0.12, 1.32, 0x552e18);
      box(x, 12.89, z, 1.23, 0.025, 1.23, 0x1c694a);
      for (const e of [-1, 1])
        for (const d of [-1, 1])
          box(x + e * 0.54, 12.42, z + d * 0.54, 0.083, 0.81, 0.083, 0x754429);
      for (let j = 0; j < 4; j++) {
        const a = (j * pi) / 2,
          dx = Math.cos(a),
          dz = Math.sin(a);
        const X = x + 1.025 * dx,
          Z = z + 1.025 * dz;
        cyl(X, 12.49, Z, 0.252, 0.083, 0x942814);
        for (const e of [-1, 1])
          for (const d of [-1, 1])
            cyl(X + e * 0.13, 12.26, Z + d * 0.13, 0.026, 0.46, 0x927e52);
        for (let k = 0; k < 13; k++) {
          const u = x + dx * 0.47 + dz * (k - 6) * 0.058,
            v = z + dz * 0.47 - dx * (k - 6) * 0.058;
          box(u, 12.945, v, 0.05, 0.08, 0.05, 0xffecc0);
          box(u, 12.99, v, 0.05, 0.014, 0.05, 0x234e36);
          cyl(
            u,
            12.95,
            v,
            0.01,
            0.055,
            k % 3 ? 0xc4160f : 0x253d73,
            plain,
            (dz * pi) / 2,
            (dx * pi) / 2,
          );
        }
      }
      for (let i = 0; i < 12; i++) {
        const X = x + ((i % 4) - 1.5) * 0.092,
          Z = z + (Math.floor(i / 4) - 1) * 0.111;
        box(X, 12.924, Z, 0.061, 0.04, 0.086, 0xffe3a9);
        for (let j = 0; j <= i % 3; j++)
          cyl(
            X,
            12.946,
            Z - 0.021 + j * 0.021,
            0.009,
            0.005,
            i % 2 ? 0xaa1915 : 0x173916,
          );
      }
      cyl(x, 14.54, z, 0.012, 0.94, black);
      cyl(x, 14.04, z, 0.105, 0.255, 0x234a35, plain, 0, 0, 0.41);
      cyl(x, 13.91, z, 0.39, 0.022, 0xffe6a5, lit);
      lamp(x, 13.79, z, amber, 4.2, 1.44);
    }
  }
  upperPassage();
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
  // Distant matte on a dome beyond the three-dimensional skyline.
  const sky = loader.load("/harbour.png");
  sky.colorSpace = T.SRGBColorSpace;
  sky.wrapS = T.MirroredRepeatWrapping;
  sky.repeat.x = 4;
  const dome = new T.SphereGeometry(66, 96, 72);
  const uv = dome.attributes.uv;
  const tint = [];
  for (let i = 0; i < uv.count; i++) {
    const a = uv.getY(i) - 0.5;
    uv.setY(i, 0.42 + Math.tanh(4.5 * a) * 0.58);
    const t = 1 - T.MathUtils.smoothstep(a, 0.15, 0.48);
    tint.push(t, t, t);
  }
  dome.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  const horizon = new T.Mesh(
    dome,
    new T.MeshBasicMaterial({
      map: sky,
      vertexColors: true,
      side: T.BackSide,
      fog: false,
    }),
  );
  horizon.position.y = 17;
  scene.add(horizon);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 10; j++) {
      const x = -21 + rand() * 43,
        z = s * (25 + rand() * 16),
        h = 12 + rand() * 9;
      box(x, h / 2, z, 5, h, 5, 0x4b555b, stone);
      for (let k = 0; k < 4; k++) {
        const X = x + k - 1.5;
        if (rand() < 0.52)
          box(
            X,
            h - 1.6,
            z - 2.5 * s,
            0.63,
            1.14,
            0.06,
            rand() < 0.5 ? 0xa1bcbc : 0xcfa068,
            lit,
          );
        if (rand() < 0.5) cyl(X, h + 0.86, z, 0.022, 2.5, black);
      }
    }
  }
  for (const z of [-12, -5, 4, 12]) {
    const Y = 19 + rand() * 2;
    cyl(2.04, (Y + 15) / 2, z, 0.046, Y - 15, 0x857d71, rust);
    for (let j = 0; j < 2; j++) {
      const y = Y - 0.25 - j * 0.93;
      cyl(2.04, y, z, 0.026, 1.72, 0x939086, plain, 0, pi / 2);
      for (let i = -3; i <= 3; i++)
        cyl(
          2.04 + i * 0.24,
          y + 0.025,
          z,
          0.015,
          0.68 + i * 0.1,
          0xa49a8c,
          plain,
          pi / 2,
        );
    }
    for (const side of [-1, 1])
      cyl(4 + side * 0.29, 16.72, z + 1.398, 0.033, 3.41, 0x786c62, rust);
    for (let k = 0; k < 12; k++)
      cyl(
        4,
        15.25 + k * 0.28,
        z + 1.399,
        0.018,
        0.61,
        0x877d6e,
        rust,
        0,
        pi / 2,
      );
    cyl(4, 15.25, z - 0.98, 0.082, 4.18, 0x7d8076, rust, 0, pi / 2);
    for (let j = 0; j < 3; j++) {
      if (z === 4)
        cyl(2.05 + j * 0.19, 15.16, 0, 0.083, 32.5, 0x838d85, rust, pi / 2);
      cable(2, 18.85 + j * 0.15, z, 9.14, 18.06, z + 1, 0.47 + rand() * 0.46);
    }
    cyl(9.14, 16.59, z + 1, 0.049, 3.18, 0x988772, rust);
    cyl(8.83, 18.04, z + 1, 0.042, 0.71, black, plain, 0, pi / 2);
    cyl(8.54, 17.98, z + 1, 0.159, 0.184, black, plain, 0, 0, 0.27);
    cyl(8.54, 17.86, z + 1, 0.21, 0.054, 0xffefb8, lit);
    lamp(8.54, 17.64, z + 1, z > 0 ? amber : teal, 8, 2.95);
    lamp(5.53, 16.3, z - 0.88, z < 0 ? amber : teal, 3.2, 1.05);
    box(5.28, 16.34, z - 0.74, 0.15, 0.49, 0.09, 0xffeec3, lit);
    box(4, 15.089, z, 2.51, 0.18, 2.53, 0xa49e94, stone);
    shadow(4, 15.018, z, 4, 4);
  }
  for (let i = -15; i <= 15; i += 3) {
    cyl(9.3, 16.06, i, 0.032, 0.84, black);
    for (let k = 0; k < 3; k++)
      cyl(9.3, 15.97 + k * 0.23, i, 0.024, 3.04, 0x87745d, rust, pi / 2);
  }
  // Store static irradiance at vertices and merge by surface.
  for (const { material: m, geos: list, region } of batches.values()) {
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
        const ao = y < 0.18 ? (m === furniture ? 0.92 : 0.26) : 1;
        c.setXYZ(i, c.getX(i) * r * ao, c.getY(i) * g * ao, c.getZ(i) * b * ao);
      }
    const mesh = new T.Mesh(geo, m);
    mesh.castShadow = m !== shadowMat && m !== lit;
    mesh.receiveShadow = mesh.castShadow;
    geo.computeBoundingBox();
    chunks.push({ mesh, box: geo.boundingBox!, region });
    scene.add(mesh);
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
  mat.uniforms.deck = { value: 0 };

  mat.uniforms.time = { value: 0 };
  mat.vertexShader =
    "varying vec2 st;\n" +
    mat.vertexShader.replace("vUv =", "st=uv*vec2(8.,13.);vUv =");
  mat.fragmentShader =
    "varying vec2 st; uniform sampler2D grit,road;uniform float time,deck;\n" +
    mat.fragmentShader.replace(
      "gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );",
      `
vec2 q=vUv.xy/vUv.w;
vec2 uv=st*mix(vec2(1.),vec2(.32,.82),deck);
vec2 d=texture2D(grit,uv).rg-.5;
float wet=smoothstep(.22,.7,texture2D(grit,st*.27).r);
// Expanding wavefronts at individual stationary drop sites.
vec2 cell=uv*8.;
float phase=fract(dot(floor(cell),vec2(.2382,.7783)));
float age=fract(1.62*time+phase);
vec2 delta=fract(cell)-.5;
float radius=length(delta);
float ring=(1.-smoothstep(.0,.041,abs(radius-age*.47)))*(1.-age);
q+=d*vec2(.041,.21)+ring*delta*.059;

vec3 col=texture2D(tDiffuse,q).rgb;
gl_FragColor=vec4(col*(.16+.53*wet)+texture2D(road,uv).rgb*(.137+col)+ring*.042,1.);`,
    );
  const drawMirror = ground.onBeforeRender.bind(ground);
  const lastEye = new V(),
    lastDir = new T.Quaternion();
  let lastUpdate = -1;
  ground.onBeforeRender = (...args) => {
    const camera = args[2],
      time = mat.uniforms.time.value;
    if (
      camera.position.equals(lastEye) &&
      camera.quaternion.equals(lastDir) &&
      time - lastUpdate < 0.18
    )
      return;
    lastEye.copy(camera.position);
    lastDir.copy(camera.quaternion);
    lastUpdate = time;
    drawMirror(...args);
  };
  // Add direct light and projected shadows to the asphalt independently of the reflection.
  const diffuse = mat.uniforms.road.value.clone();
  diffuse.repeat.set(8, 13);
  const directMaterial = new T.MeshPhongMaterial({
    map: diffuse,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    specular: 0x121212,
    shininess: 18,
    opacity: 0.43,
  });
  directMaterial.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      "outgoingLight=reflectedLight.directDiffuse+reflectedLight.directSpecular;\n#include <opaque_fragment>",
    );
  };
  const direct = new T.Mesh(ground.geometry, directMaterial);
  direct.receiveShadow = true;
  direct.position.z = 0.0012;
  ground.add(direct);
  scene.add(ground);
  const streetBase = new T.Mesh(
    new T.PlaneGeometry(25, 40),
    new T.MeshBasicMaterial({ color: 0x1b2526 }),
  );
  streetBase.rotation.x = -pi / 2;
  streetBase.position.y = -0.025;
  scene.add(streetBase);
  const frustum = new T.Frustum(),
    matrix = new T.Matrix4();
  function visibility(camera: T.PerspectiveCamera) {
    diffuse.repeat.set(8 * ground.scale.x, 13 * ground.scale.y);
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      matrix.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    );
    const p = camera.position;
    for (const { box, mesh, region } of chunks) {
      // Preserve objects above the view that can still appear in a puddle.
      const direct = frustum.intersectsBox(box);
      const reflection =
        ground.visible &&
        box.distanceToPoint(p) < 14 &&
        box.max.y >= ground.position.y;
      mesh.visible = direct || reflection;
      if (region === "roof" && p.y < 4 && camera.rotation.x < 0.26)
        mesh.visible = false;
      if (
        region === "street" &&
        p.y > 15 &&
        p.x > 2.9 &&
        camera.rotation.x > -0.44
      )
        mesh.visible = false;
    }
  }
  const counterLight = new T.SpotLight(0xffac62, 6.8, 7, 1.08, 0.72);
  counterLight.position.set(2.02, 2.03, 0.42);
  counterLight.target.position.set(0.44, 0.16, 0.55);
  counterLight.castShadow = true;
  counterLight.shadow.mapSize.set(1024, 1024);
  counterLight.shadow.camera.near = 0.07;
  counterLight.shadow.normalBias = 0.014;
  counterLight.shadow.bias = -0.00022;
  counterLight.shadow.radius = 2.7;
  counterLight.shadow.autoUpdate = false;
  counterLight.shadow.needsUpdate = true;
  scene.add(counterLight, counterLight.target);
  const glow = new T.PointLight(0xff230a, 6, 5);
  glow.position.set(0.42, 3.02, 3.19);
  scene.add(glow);
  const tube = new T.PointLight(teal, 4, 6);
  tube.position.set(-0.35, 2.65, 6.15);
  scene.add(tube);
  return {
    faces,
    fan,
    blocks,
    vents,
    drips,
    mat,
    halo,
    ground,
    loaded,
    visibility,
  };
}
