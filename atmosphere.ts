import * as T from "three";

// Build a tileable fractal density field once, then advect it through the steam.
function density() {
  const size = 128;
  const field = new Float32Array(size * size);
  for (let n = 4; n <= 64; n *= 2) {
    const cells = Float32Array.from({ length: n * n }, () => Math.random());
    const at = (x: number, y: number) => cells[(x % n) + (y % n) * n];
    for (let i = 0; i < field.length; i++) {
      const u = ((i % size) * n) / size,
        v = (Math.floor(i / size) * n) / size;
      const x = Math.floor(u),
        y = Math.floor(v),
        a = T.MathUtils.smoothstep(u - x, 0, 1),
        b = T.MathUtils.smoothstep(v - y, 0, 1);
      field[i] +=
        T.MathUtils.lerp(
          T.MathUtils.lerp(at(x, y), at(x + 1, y), a),
          T.MathUtils.lerp(at(x, y + 1), at(x + 1, y + 1), a),
          b,
        ) / Math.sqrt(n);
    }
  }
  const map = new T.DataTexture(
    Uint8Array.from(field, (v) => Math.min(255, Math.max(0, (v - 0.27) * 370))),
    size,
    size,
    T.RedFormat,
  );
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function vapour(scene: T.Scene, vents: T.Vector3[]) {
  const clock = { value: 0 };
  const noise = density();
  const material = new T.ShaderMaterial({
    uniforms: { t: clock, cloud: { value: noise } },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
 varying vec2 v;
 varying float phase;
 varying float mist;
 void main(){
  v=uv;
  vec3 anchor=modelMatrix[3].xyz;
  phase=anchor.z*4.3+anchor.x;
  mist=step(anchor.y,1.2);
  vec4 p=viewMatrix*vec4(anchor,1.);
  p.xy+=position.xy*mix(vec2(1.18,1.54),vec2(3.9,1.55),mist);
  gl_Position=projectionMatrix*p;
 }`,
    fragmentShader: `
 varying vec2 v;
 varying float phase,mist;
 uniform float t;
 uniform sampler2D cloud;
 void main(){
  vec2 flow=vec2(phase+.028*t,-t*mix(.44,.045,mist));
  float drift=texture2D(cloud,v*.6+flow*.57).r-.5;
  vec2 q=v+vec2(.15*drift+.07*sin(phase+v.y*5.+t),0.);
  float f=texture2D(cloud,q*.78+flow).r;
  float edge=abs(q.x-.5)/(.118+v.y*.39+mist*.36);
  float amp=smoothstep(.0,.14,v.y)*(1.-smoothstep(.3,1.,v.y))*(1.-smoothstep(.04,1.,edge));
  amp*=smoothstep(.0,.18,v.x)*smoothstep(.0,.18,1.-v.x);
  gl_FragColor=vec4(mix(vec3(1.,.85,.65),vec3(.23,.76,.78),mist),f*amp*mix(.36,.058,mist));
 }`,
  });
  const plane = new T.PlaneGeometry();
  for (const p of [
    ...vents,
    new T.Vector3(0, 0.22, -6),
    new T.Vector3(-10, 0.16, 5),
    new T.Vector3(0.7, 0.13, 10),
  ]) {
    const mesh = new T.Mesh(plane, material);
    mesh.position.copy(p);
    mesh.position.y += p.y > 1 ? 0.69 : 0.38;
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  return clock;
}
