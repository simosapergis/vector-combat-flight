import * as T from "three";

// Integer wave vectors make the height field seamless. Mipmaps filter short
// waves at altitude, where individual crests would shimmer between pixels.
function waveMap() {
  const size = 256,
    field = new Float32Array(size * size);
  let seed = 127;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 64; i++) {
    const angle = (random() - 0.5) * 2.1,
      freq = 4 + random() ** 2 * 43;
    const dx = (Math.round(Math.sin(angle) * freq) * 2 * Math.PI) / size;
    const dy = (Math.round(Math.cos(angle) * freq) * 2 * Math.PI) / size;
    const phase = random() * Math.PI * 2;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        field[y * size + x] += Math.sin(dx * x + dy * y + phase) / freq;
  }
  const bytes = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < field.length; i++) {
    const right = i % size === size - 1 ? i + 1 - size : i + 1;
    bytes[i * 4] = 128 + 590 * (field[right] - field[i]);
    bytes[i * 4 + 1] =
      128 + 460 * (field[(i + size) % field.length] - field[i]);
    bytes[i * 4 + 2] = 128 + 78 * field[i];
    bytes[i * 4 + 3] = 255 * random();
  }
  const map = new T.DataTexture(new Uint8Array(bytes.buffer), size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// Match the first strip of mountain mesh, including its submerged vertices.
function coastMap(height) {
  const count = 881,
    data = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    for (let side of [-1, 1]) {
      const z = (20000 * i) / (count - 1) - 10000,
        step = 2350 / 104;
      let x = 600,
        h = 0;
      while (!h && x < 1600) {
        x += step;
        h = height(side * x, z);
      }
      data[4 * i + (side > 0 ? 1 : 0)] = Math.round(
        (x - (step * h) / (h + 7) - 600) / 4,
      );
    }
  }
  const map = new T.DataTexture(data, count, 1);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function ocean(height) {
  const grid = new T.PlaneGeometry(2, 2, 144, 144);
  grid.rotateX(-Math.PI / 2);
  const material = new T.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      waves: { value: waveMap() },
      coast: { value: coastMap(height) },
    },
    vertexShader: `
    varying vec3 v;
    uniform float time;
    void main(){
      vec2 q=position.xz;
      vec2 p=cameraPosition.xz+q*(115.+18000.*pow(abs(q),vec2(3.)));
      float swell=.48*sin(dot(p,vec2(.041,.122))+time*1.12)
                 +.26*sin(dot(p,vec2(-.18,.064))+time*1.45)
                 +.12*sin(dot(p,vec2(.28,.29))-time*1.98);
      v=vec3(p.x,swell*(1.-smoothstep(220.,650.,length(p-cameraPosition.xz))),p.y);
      gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
    }`,
    fragmentShader: `
    varying vec3 v;
    uniform float time;
    uniform sampler2D waves, coast;
    void main(){
      vec2 p=v.xz;
      vec3 eye=cameraPosition-v;
      float dist=length(eye);
      vec3 view=eye/dist;
      mat2 rot=mat2(.8,.6,-.6,.8);
      vec3 swell=texture2D(waves,p/790.+time*vec2(.001,.004)).rgb-.5;
      vec3 chop=texture2D(waves,rot*p/176.+time*vec2(-.004,.012)).rgb-.5;
      vec3 ripple=texture2D(waves,p/43.+time*vec2(.013,.029)).rgb-.5;
      vec3 fine=texture2D(waves,rot*p/9.-time*vec2(.023,.055)).rgb-.5;
      vec2 slope=.26*swell.xy+.36*(chop.xy*rot)+.31*ripple.xy+.21*(fine.xy*rot);
      vec3 n=normalize(vec3(slope.x,1.,slope.y));
      vec3 reflected=reflect(-view,n);
      float fresnel=.045+.83*pow(1.-clamp(dot(n,view),0.,1.),4.);
      vec2 edge=texture2D(coast,vec2((p.y*.044+440.5)/881.,.5)).rg;
      float depth=600.+1020.*(p.x>0.?edge.y:edge.x)-abs(p.x);
      float shallows=1.-smoothstep(0.,320.,depth+85.*swell.z+39.*chop.z);
      float variation=texture2D(waves,p*.00021).b;
      vec3 deep=mix(vec3(.012,.115,.22),vec3(.025,.35,.45),variation);
      vec3 water=mix(deep,vec3(.08,.72,.69),shallows);
      water+=vec3(.01,.11,.13)*(swell.z+chop.z);
      vec3 sky=mix(vec3(.82,.91,.98),vec3(.15,.43,.72),smoothstep(.0,.68,reflected.y));
      float ridge=smoothstep(.04,.25,abs(reflected.x)*.33-reflected.y);
      sky=mix(sky,vec3(.12,.25,.30),ridge*.85);
      vec3 c=mix(water,sky,fresnel);
      vec3 sun=normalize(vec3(.38,.31,-1.));
      float spec=max(dot(reflected,sun),0.);
      c+=vec3(1.,.92,.76)*(.12*pow(spec,14.)+.32*pow(spec,190.)+1.6*pow(spec,1350.));
      float crest=swell.z+.68*chop.z+.42*ripple.z;
      float foam=smoothstep(.46,.69,crest)*.68;
      float shore=depth+chop.z*29.+ripple.z*14.;
      float wash=.5+.5*cos(.32*shore-time*1.7);
      foam+= (1.-smoothstep(0.,44.,shore))*(.48+.38*wash+.65*crest);
      float beam=26.-24.*clamp((-p.y-95.)/94.,0.,1.);
      vec2 hull=abs(p)-vec2(beam,189.);
      float hullDist=length(max(hull,0.));
      c*=.64+.36*smoothstep(0.,32.,hullDist);
      foam+=(1.-smoothstep(1.,18.,hullDist))*(.56+ripple.z+fine.z);
      c=mix(c,vec3(.84,.98,1.),clamp(foam,0.,1.));
      float fog=dist*.000193;
      gl_FragColor=vec4(mix(c,vec3(.765,.87,.93),1.-exp(-fog*fog)),1.);
    }`,
  });
  const mesh = new T.Mesh(grid, material);
  mesh.frustumCulled = false;
  return mesh;
}
