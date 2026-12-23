import * as T from "three";

const coast = 600,
  tileWidth = 2350,
  columns = [104, 48, 32, 24],
  rows = 110,
  dz = 2500 / rows;
const fields = new Map();
function hash(i, j) {
  let n = Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801);
  n = Math.imul(n ^ (n >>> 16), 2246822507);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}
function noise(x, z) {
  const i = Math.floor(x),
    j = Math.floor(z);
  let a = x - i,
    b = z - j;
  a *= a * (3 - 2 * a);
  b *= b * (3 - 2 * b);
  return (
    (1 - b) * ((1 - a) * hash(i, j) + a * hash(i + 1, j)) +
    b * ((1 - a) * hash(i, j + 1) + a * hash(i + 1, j + 1))
  );
}

function elevation(x, z) {
  const side = Math.sign(x);
  const d =
    Math.abs(x) -
    900 -
    520 * noise(z / 800, side) +
    320 * noise(x / 300, z / 350);
  if (d <= 0) return -7;
  // Bend the ridge axes and rotate successive octaves to break up grid lines.
  let u = (x + 360 * noise(x / 740, z / 930)) / 1460;
  let v = (z + 400 * noise(x / 860, z / 1050)) / 1460;
  let sum = 0,
    amplitude = 1,
    weight = 1;
  for (let i = 0; i < 7; i++) {
    let ridge = 1 - Math.abs(2 * noise(u, v) - 1);
    ridge *= 0.32 + 0.68 * ridge;
    sum += amplitude * ridge * weight;
    weight = Math.min(1, 0.38 + ridge * 1.1);
    amplitude *= 0.5;
    const next = 1.67 * u + 1.24 * v + 12;
    v = 1.67 * v - 1.24 * u + 5;
    u = next;
  }
  const foothills = 95 + 230 * noise(x / 540, z / 630);
  return (
    Math.min(1, d / 550) * foothills +
    T.MathUtils.smoothstep(d, 50, 1950) * (sum * 670 + 125)
  );
}

function slopeGrid(side, col) {
  const id = side * (col + 1);
  if (fields.has(id)) return fields.get(id);
  const count = columns[col],
    stride = count + 1,
    dx = tileWidth / count;
  const grid = new Float32Array(stride * (8 * rows + 1));
  for (let j = 0; j <= 8 * rows; j++)
    for (let i = 0; i <= count; i++)
      grid[j * stride + i] = elevation(
        side * (coast + tileWidth * col + i * dx),
        j * dz - 10000,
      );
  const field = { grid, stride, dx };
  fields.set(id, field);
  return field;
}

// Interpolate the same two triangles used by the mesh for targets and collisions.
export function height(x, z) {
  const a = Math.abs(x) - coast;
  if (a < 0 || a >= 4 * tileWidth || Math.abs(z) >= 10000) return 0;
  const col = Math.floor(a / tileWidth);
  const { grid, stride, dx } = slopeGrid(Math.sign(x), col);
  const u = (a - col * tileWidth) / dx,
    v = (z + 10000) / dz;
  const i = Math.floor(u),
    j = Math.floor(v),
    idx = i + j * stride;
  const fx = u - i,
    fz = v - j;
  const h =
    fx + fz <= 1
      ? grid[idx] * (1 - fx - fz) + grid[idx + 1] * fx + grid[idx + stride] * fz
      : grid[idx + 1 + stride] * (fx + fz - 1) +
        grid[idx + 1] * (1 - fz) +
        grid[idx + stride] * (1 - fx);
  return Math.max(0, h);
}

// Filtered noise for rock strata, fractures, ground cover and snow boundaries.
function detailMap() {
  const size = 256,
    data = new Uint8Array(size * size * 4);
  for (let i = 0; i < data.length; i++) data[i] = hash(i, 321) * 255;
  const map = new T.DataTexture(data, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
function landMaterial() {
  return new T.ShaderMaterial({
    uniforms: { grit: { value: detailMap() } },
    vertexShader: `
    varying vec3 p,n;
    varying float shade;
    attribute float basin;
    void main(){
      p=position;n=normal;shade=basin;
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    uniform sampler2D grit;
    varying vec3 p,n;
    varying float shade;
    vec3 grain(vec2 q){return texture2D(grit,q/256.).rgb-.5;}
    vec3 surface(vec3 q,vec3 w){
      return grain(q.zy)*w.x+grain(q.xz)*w.y+grain(q.xy)*w.z;
    }
    void main(){
      vec3 normal=normalize(n);
      vec2 uv=vec2(p.x+p.z*.68,p.y+.27*p.z-.13*p.x);
      vec3 w=normal*normal;
      vec3 large=surface(p*.017,w)+.55*surface(p*.052,w);
      vec3 detail=surface(p*.136+large*1.2,w)+.58*surface(p*.44,w);
      vec3 moss=grain(p.xz*.074)+.6*grain(p.xz*.31)+.33*grain(p.xz*.83);
      float height=p.y+large.r*96.+detail.g*48.;
      float steep=1.-normal.y+.21*large.b+.14*detail.b;
      float stone=smoothstep(.15,.38,steep)+smoothstep(530.,920.,height);
      float snow=smoothstep(810.,970.,height-425.*steep+normal.z*115.);
      float striation=grain(vec2(uv.x*.027,uv.y*.19+large.g*3.)).r;
      float fissure=abs(large.r+.53*detail.r+.22*striation);
      float rockLight=.72+.3*large.g+.24*detail.g+.115*striation+.34*smoothstep(.015,.13,fissure);
      vec3 rock=mix(vec3(.32,.33,.36),vec3(.69,.64,.54),.52+large.b*.68)*rockLight;
      vec3 green=mix(vec3(.065,.19,.155),vec3(.43,.5,.21),smoothstep(-.28,.6,large.r+moss.b*.41));
      green*=1.+moss.g*.49+detail.g*.19;
      vec3 c=mix(green,rock,clamp(stone,0.,1.));
      c=mix(c,vec3(.93,.95,.99)+detail.g*.09,snow*(1.-smoothstep(.36,.85,steep)));
      float beach=1.-smoothstep(4.,14.,p.y+5.*moss.g+steep*28.);
      c=mix(c,vec3(.82,.74,.57)+.1*moss.b,beach);
      vec3 lightDir=normalize(vec3(-.72,.84,.48));
      vec3 face=normalize(normal+.24*detail+.13*large);
      float light=max(0.,dot(face,lightDir));
      c*=shade*(vec3(.39,.49,.63)+vec3(.86,.76,.61)*light);
      float dist=length(cameraPosition-p);
      float haze=1.-exp(-dist*(.00006+.000000024*dist));
      vec3 air=mix(vec3(.43,.64,.81),vec3(.765,.87,.93),smoothstep(1700.,8200.,dist));
      gl_FragColor=vec4(mix(c,air,haze),1.);
    }`,
  });
}
export function mountains(scene) {
  const material = landMaterial();
  const trees = new T.ConeGeometry(1, 1, 5, 1, true);
  const needles = new T.MeshLambertMaterial({ flatShading: true });
  const transform = new T.Matrix4(),
    color = new T.Color();
  for (const side of [-1, 1])
    for (let col = 0; col < columns.length; col++) {
      const { grid, stride, dx } = slopeGrid(side, col);
      const count = columns[col];
      for (let row = 0; row < 8; row++) {
        const geo = new T.PlaneGeometry(tileWidth, 2500, count, rows);
        const { position, normal } = geo.attributes;
        const basin = new T.BufferAttribute(
          new Float32Array(position.count),
          1,
        );
        const forest = [];
        for (let i = 0; i < position.count; i++) {
          const a = i % stride,
            b = Math.floor(i / stride) + row * rows;
          const x = side * (coast + col * tileWidth + a * dx),
            z = b * dz - 10000;
          const idx = a + b * stride,
            y = grid[idx];
          const left = a ? grid[idx - 1] : elevation(x - side * dx, z);
          const right = a < count ? grid[idx + 1] : elevation(x + side * dx, z);
          const north = grid[idx - stride] ?? y,
            south = grid[idx + stride] ?? y;
          const nx = (side * (left - right)) / (2 * dx),
            nz = (north - south) / (2 * dz);
          position.setXYZ(i, x, y, z);
          normal.setXYZ(i, nx, 1, nz);
          basin.setX(
            i,
            T.MathUtils.clamp(
              0.92 + (4 * y - left - right - north - south) * 0.005,
              0.56,
              1.08,
            ),
          );
          if (
            col === 0 &&
            y > 20 &&
            y < 520 &&
            nx * nx + nz * nz < 0.55 &&
            noise(x / 126, z / 126) > 0.35
          ) {
            for (let j = 0; j < 4; j++) {
              const tx = x + dx * (hash(idx, j) - 0.5),
                tz = z + dz * (hash(idx, j + 8) - 0.5);
              forest.push([tx, height(tx, tz), tz, 9 + 12 * hash(idx, j + 15)]);
            }
          }
        }
        geo.normalizeNormals();
        geo.setAttribute("basin", basin);
        if (side < 0) {
          const ids = geo.index.array;
          for (let j = 0; j < ids.length; j += 3) {
            const tmp = ids[j];
            ids[j] = ids[j + 1];
            ids[j + 1] = tmp;
          }
        }
        scene.add(new T.Mesh(geo, material));
        if (forest.length) {
          const grove = new T.InstancedMesh(trees, needles, forest.length);
          forest.forEach(([x, y, z, h], i) => {
            transform
              .makeScale(h * 0.31, h, h * 0.31)
              .setPosition(x, y + h * 0.29, z);
            grove.setMatrixAt(i, transform);
            grove.setColorAt(
              i,
              color.setHex(0x254532).multiplyScalar(0.42 + hash(i, row) * 0.84),
            );
          });
          scene.add(grove);
        }
      }
    }
}
