import { height, mountains, setTerrain } from "./terrain";
export { height };
import { ocean } from "./ocean";
import * as T from "three";
import { carrier } from "./carrier";
import { part } from "./jet";
export function light(scene) {
  scene.add(new T.HemisphereLight(0xe2efff, 0x8294aa, 1.65));
  let sun = new T.DirectionalLight(0xffefd8, 2.52);
  sun.position.set(-5, 8, 2);
  scene.add(sun);
}
export function world(scene) {
  light(scene);
  scene.fog = new T.FogExp2(0xc3deed, 0.000193);
  let sky = part(
    scene,
    new T.SphereGeometry(16000, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      vertexShader:
        "varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec3 v;
 float hash(vec2 p){return fract(sin(dot(mod(p,1000.),vec2(23.18,89.41)))*17361.27);}
 float n(vec2 p){vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);
 return mix(mix(hash(i),hash(i+vec2(1,0)),a.x),mix(hash(i+vec2(0,1)),hash(i+1.),a.x),a.y);}
 void main(){vec3 d=normalize(v);float h=max(.001,d.y);
 vec3 c=mix(vec3(.81,.9,.95),vec3(.11,.42,.71),1.-exp(-4.*h));
 vec2 p=d.xz/(h+.025)*1.7;float f=0.;float a=.51;
 for(int i=0;i<6;i++){f+=a*n(p);p*=2.09;a*=.53;}
 c=mix(c,vec3(1.,.992,.97),smoothstep(.45,.78,f)*smoothstep(.01,.14,h));
 gl_FragColor=vec4(c,1.);}`,
    }),
  );
  const landscapes = new Map();
  let active;
  function selectTerrain(canyon) {
    setTerrain(canyon);
    if (active) scene.remove(active.group);
    if (!landscapes.has(canyon)) {
      const group = new T.Group();
      const sea = ocean(height);
      group.add(sea);
      mountains(group);
      landscapes.set(canyon, { group, sea });
    }
    active = landscapes.get(canyon);
    scene.add(active.group);
  }
  selectTerrain(false);
  scene.add(carrier());
  return {
    selectTerrain,
    update(cam, t) {
      sky.position.copy(cam.position);
      active.sea.material.uniforms.time.value = t;
    },
  };
}
