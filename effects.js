import * as T from "three";

const rand = Math.random,
  vec = () => new T.Vector3(),
  white = new T.Color(0xffffff);

// A single textured quad batch handles exhaust, blast clouds, embers and spray.
function cloudTexture() {
  const size = 128,
    pixels = new Uint8Array(size * size * 4);
  const grid = Float32Array.from({ length: size * size }, rand);
  function noise(x, y) {
    let i = Math.floor(x),
      j = Math.floor(y),
      a = x - i,
      b = y - j;
    const at = (u, v) => grid[(u % size) + size * (v % size)];
    return T.MathUtils.lerp(
      T.MathUtils.lerp(at(i, j), at(i + 1, j), a),
      T.MathUtils.lerp(at(i, j + 1), at(i + 1, j + 1), a),
      b,
    );
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let f = 0;
      for (let n = 4; n <= 64; n *= 2)
        f += (noise((x * n) / size, (y * n) / size) * 2.1) / n;
      const i = (y * size + x) * 4,
        r = Math.hypot(x - 64, y - 64) / 64;
      pixels[i] = 255 * Math.min(1, f * 1.5 + 0.09 - y / 480);
      pixels[i + 1] =
        255 * T.MathUtils.smoothstep(1 - r + f - 0.53, 0.16, 0.68);
      pixels[i + 2] = 255;
      pixels[i + 3] = 255;
    }
  const map = new T.DataTexture(pixels, size, size);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
export function effects(scene) {
  const limit = 1600,
    geo = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1));
  const attr = (name, n) => {
    let a = new T.InstancedBufferAttribute(new Float32Array(limit * n), n);
    a.setUsage(T.DynamicDrawUsage);
    geo.setAttribute(name, a);
    return a;
  };
  const center = attr("centerSize", 4),
    tint = attr("tint", 4),
    shape = attr("shape", 3);
  const batch = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: { cloud: { value: cloudTexture() } },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute vec4 centerSize,tint;
   attribute vec3 shape;
   varying vec4 colorV; varying vec2 coord; varying float kind;
   void main(){
    colorV=tint;coord=uv;kind=shape.x;
    vec4 p=viewMatrix*vec4(centerSize.xyz,1.);
    float c=cos(shape.y),s=sin(shape.y);
    p.xy+=mat2(c,s,-s,c)*(position.xy*vec2(shape.z,1.))*centerSize.w;
    gl_Position=projectionMatrix*p;
   }`,
      fragmentShader: `uniform sampler2D cloud;
   varying vec4 colorV; varying vec2 coord; varying float kind;
   void main(){
    vec2 uv=coord*2.-1.;float r=length(uv);
    vec2 tex=texture2D(cloud,coord).rg;
    float a=kind>3.5?tex.g:kind<.5?tex.g:kind<1.5?pow(max(0.,1.-r),2.):kind<2.5?1.-smoothstep(.42,1.,r):1.-smoothstep(0.,.065,abs(r-.92));
    gl_FragColor=vec4(colorV.rgb*(kind<.5?tex.r:1.),colorV.a*a);
    if(kind>3.5){
     float heat=smoothstep(.43,1.,tex.r-.17*r);
     gl_FragColor.rgb=mix(vec3(.24,.018,.002),colorV.rgb*vec3(1.6,2.,1.),heat);
     gl_FragColor.rgb+=vec3(.75,.53,.17)*heat*heat*colorV.a;
    }
    #include <colorspace_fragment>
   }`,
    }),
  );
  geo.instanceCount = 0;
  batch.frustumCulled = false;
  scene.add(batch);
  const pool = Array.from({ length: limit }, () => ({
    p: vec(),
    v: vec(),
    color: new T.Color(),
    end: new T.Color(),
    life: 0,
  }));
  let next = 0;
  function emit(pos, type, life, size, growth, color, end, opacity, layer = 0) {
    const o = pool[next];
    next = (next + 1) % limit;
    o.p.copy(pos);
    o.v.setScalar(0);
    o.color.set(color);
    o.end.set(end);
    Object.assign(o, {
      type,
      life,
      size,
      growth,
      opacity,
      layer,
      age: 0,
      gravity: 0,
      angle: rand() * 6.28,
      aspect: 1,
    });
    return o;
  }
  function blast(pos, scale, water = false) {
    const burst = (type, time, size, growth, color, end, alpha, layer) =>
      emit(
        pos,
        type,
        time,
        size * scale,
        growth * scale,
        color,
        end,
        alpha,
        layer,
      );
    const ring = burst(3, 0.68, 10, 360, 0xfff3cd, 0xffffff, 0.72, 1);
    ring.angle = Math.PI / 2;
    ring.aspect = 0.23;
    for (let i = 0; i < 20; i++) {
      const a = rand() * 6.28,
        r = (20 + rand() * 48) * scale;
      const smoke = burst(
        0,
        water ? 1.25 : 3 + rand() * 1.8,
        28,
        65 + rand() * 62,
        water ? 0xeaffff : 0x211c1a,
        water ? 0x9ebaca : 0x73767a,
        0.96,
        0,
      );
      smoke.v.set(
        Math.sin(a) * r * 0.35,
        (12 + rand() * 24) * scale,
        Math.cos(a) * r * 0.35,
      );
      smoke.p.addScaledVector(smoke.v, 0.42);
      if (water || i > 13) continue;
      const flame = burst(
        4,
        0.52 + rand() * 0.63,
        23,
        48 + rand() * 42,
        0xffe26b,
        0xb51b02,
        1,
        1,
      );
      flame.v.set(Math.sin(a) * r, (rand() * 62 - 10) * scale, Math.cos(a) * r);
      flame.p.addScaledVector(flame.v, 0.22);
    }
    for (let i = 0; i < 44; i++) {
      const a = rand() * 6.28,
        r = (70 + rand() * 140) * scale;
      const spark = burst(
        2,
        0.52 + rand() * 1.15,
        1.3 + rand() * 2,
        0,
        water ? 0xfaffff : 0xfff3ad,
        water ? 0x8cc2ee : 0xff4702,
        1,
        2,
      );
      spark.v.set(
        Math.sin(a) * r,
        (rand() * 184 - 20) * scale,
        Math.cos(a) * r,
      );
      spark.gravity = 155 * scale;
      spark.aspect = 5;
    }
    if (!water) {
      burst(1, 0.85, 135, 105, 0xff880b, 0xeb3000, 0.85, 2);
      burst(1, 0.36, 220, 110, 0xfff7ce, 0xff9d13, 1.7, 3);
      burst(2, 0.26, 36, 22, 0xffffff, 0xffca39, 1, 3);
    }
  }
  const tail = vec(),
    vel = vec(),
    color = new T.Color();
  function exhaust(pos, dir, distance, ignite) {
    tail.copy(pos).addScaledVector(dir, -2);
    const count = Math.ceil(distance / 3);
    for (let i = 0; i < count; i++) {
      const puff = emit(
        tail,
        0,
        0.5 + rand() * 0.32,
        3.8,
        6 + rand() * 4,
        0xfff8de,
        0xc0ccd6,
        0.28,
      );
      puff.p.addScaledVector(dir, (-distance * i) / count);
      puff.v.set(rand() * 3 - 1.5, rand() * 3, rand() * 3 - 1.5);
    }
    emit(tail, 1, 0.09, ignite ? 10 : 6, 1, 0xffb226, 0xff4800, 1.25, 2);
    emit(tail, 2, 0.055, 1.7, 0, white, 0xffce68, 1, 3);
  }
  const view = new T.Quaternion();
  function update(dt, camera) {
    view.copy(camera.quaternion).invert();
    let n = 0;
    for (let layer = 0; layer <= 3; layer++)
      for (const o of pool) {
        if (o.layer !== layer || !o.life) continue;
        const f = o.age / o.life;
        if (f >= 1) {
          o.life = 0;
          continue;
        }
        if (o.gravity) {
          vel.copy(o.v).applyQuaternion(view);
          o.angle = Math.atan2(vel.y, vel.x);
          o.v.y -= o.gravity * dt;
        } else if (o.type === 0 || o.type === 4) o.angle += dt * 0.32;
        color.copy(o.color).lerp(o.end, Math.sqrt(f));
        center.setXYZW(
          n,
          o.p.x,
          o.p.y,
          o.p.z,
          o.size + o.growth * (1 - (1 - f) ** 2),
        );
        tint.setXYZW(
          n,
          color.r,
          color.g,
          color.b,
          Math.min(1, o.opacity * (1 - f * f)),
        );
        shape.setXYZ(n++, o.type, o.angle, o.aspect);
        o.p.addScaledVector(o.v, dt);
        o.age += dt;
      }
    geo.instanceCount = n;
    if (n) for (const a of [center, tint, shape]) a.needsUpdate = true;
  }
  return {
    blast,
    rocket(pos, axis) {
      const plume = emit(pos, 0, 0.68, 0.4, 1.8, 0xfff3cd, 0xaaaeb8, 0.63);
      plume.v.copy(axis).multiplyScalar(-6);
      emit(pos, 1, 0.12, 0.75, 0.12, 0xffe173, 0xff5311, 1, 2);
      for (let i = 0; i < 3; i++) {
        const spark = emit(pos, 2, 0.26, 0.07, 0, 0xffffcc, 0xff8421, 1, 3);
        spark.v.set(rand() * 5 - 2.5, 0, rand() * 5 - 2.5).addScaledVector(axis, -9);
        spark.gravity = 10;
        spark.aspect = 4;
      }
    },
    exhaust,
    update,
    clear() {
      for (const o of pool) o.life = 0;
      geo.instanceCount = 0;
    },
  };
}
