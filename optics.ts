import * as T from "three";

// Keep specular highlights and neon above display white until the last pass.
// The mip chain doubles as a low-frequency light field for lens scatter.
export function optics(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera) {
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  });
  const quad = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new T.Vector2();
  const mat = new T.ShaderMaterial({
    uniforms: {
      image: { value: target.texture },
      depth: { value: target.depthTexture },
      resolution: { value: size },
      clip: { value: new T.Vector2(camera.near, camera.far) },
    },
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 v;
 void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `
 uniform sampler2D image,depth;
 uniform vec2 resolution,clip;
 varying vec2 v;
 float distanceAt(vec2 p){
 return clip.x*clip.y/(clip.y-texture2D(depth,p).x*(clip.y-clip.x));}
 float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))));}
 vec3 scatter(float lod){
 vec2 d=vec2(exp2(lod)*.47)/resolution;
 vec3 c=(textureLod(image,v+d,lod).rgb+textureLod(image,v-d,lod).rgb+
 textureLod(image,v+vec2(d.x,-d.y),lod).rgb+textureLod(image,v+vec2(-d.x,d.y),lod).rgb)*.25;
 return max(vec3(0.),c-.049);
 }
 void main(){
 vec3 color=texture2D(image,v).rgb;
 float z=distanceAt(v);
 float grain=hash(gl_FragCoord.xy);
 float occlusion=0.;
 vec2 dir=vec2(cos(grain*6.28),sin(grain*6.28));
 // Paired samples cancel slopes while retaining concave corners.
 for(int i=0;i<6;i++){
 dir=mat2(-.737,.676,-.676,-.737)*dir;
 vec2 d=dir*clamp((float(i)+1.)*.018*resolution.y/z,1.,26.)/resolution;
 vec2 diff=z-vec2(distanceAt(v+d),distanceAt(v-d));
 vec2 obscured=smoothstep(.003,.045,diff)*(1.-smoothstep(.08,.49,diff));
 occlusion+=max(0.,obscured.x+obscured.y-.25);
 }
 color*=1.-min(.61,occlusion*.105);
 color+=scatter(2.)*.115+scatter(4.)*.13+scatter(5.)*.095;
 vec2 q=v-.5;
 color*=1.18-smoothstep(.03,.55,dot(q,q))*.59;
 color=max(vec3(0.),color-vec3(.004,.003,.002));
 color=pow(color,vec3(1.10,1.075,1.08));
 color=color*(2.1*color+.36)/(color*(2.05*color+.88)+.33);
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
 gl_FragColor.rgb+=(grain-.5)*.029;
 }`,
  });
  quad.add(new T.Mesh(new T.PlaneGeometry(2, 2), mat));
  return (scene: T.Scene) => {
    renderer.getDrawingBufferSize(size);
    target.setSize(size.x, size.y);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(quad, ortho);
  };
}
