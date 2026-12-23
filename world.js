import { height, mountains } from "./terrain";
export { height };
import { ocean } from "./ocean";
import * as T from "three";
import { box, part } from "./jet";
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
  const sea = ocean(height);
  scene.add(sea);
  mountains(scene);
  let ship = new T.Group();
  scene.add(ship);
  box(ship, 0x333e49, 0, 5, 0, 66, 12, 370);
  box(ship, 0x545e68, 0, 11, 0, 76, 2, 390);
  // Keep the batches local to the deck so the entire ship can be culled.
  function deckBoxes(size, material, positions) {
    const mesh = new T.InstancedMesh(
      new T.BoxGeometry(...size),
      material,
      positions.length,
    );
    const matrix = new T.Matrix4();
    positions.forEach((position, i) => {
      mesh.setMatrixAt(i, matrix.makeTranslation(...position));
    });
    mesh.computeBoundingSphere();
    ship.add(mesh);
  }
  const lights = [],
    stripes = [],
    dashes = [];
  for (const side of [-1, 1]) {
    box(ship, 0xeaece5, side * 17, 12.05, 0, 0.52, 0.1, 382);
    for (let z = -190; z < 195; z += 10) lights.push([side * 18, 12.18, z]);
    for (let z = -182; z < -156; z += 7) stripes.push([side * 9, 12.05, z]);
  }
  for (let z = -180; z < 190; z += 15) dashes.push([0, 12.06, z]);
  deckBoxes(
    [0.48, 0.28, 0.8],
    new T.MeshBasicMaterial({ color: 0x60fff6 }),
    lights,
  );
  deckBoxes(
    [12, 0.1, 3],
    new T.MeshStandardMaterial({ color: 0xffffff, flatShading: true }),
    stripes,
  );
  deckBoxes(
    [0.38, 0.12, 8],
    new T.MeshStandardMaterial({ color: 0xffbd30, flatShading: true }),
    dashes,
  );
  box(ship, 0x83909c, 29, 21, 32, 14, 18, 44);
  box(ship, 0x263645, 29, 31, 32, 16, 3, 44);
  box(ship, 0x9caab5, 29, 34, 32, 17, 3, 46);
  box(ship, 0x566370, 29, 43, 32, 1, 18, 1);
  return (cam, t) => {
    sky.position.copy(cam.position);
    sea.material.uniforms.time.value = t;
  };
}
