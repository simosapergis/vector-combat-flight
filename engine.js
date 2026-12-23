import * as T from "three";

// Render only the small volume behind each nozzle. Distances are in nozzle radii.
const volume = new T.BoxGeometry(5, 5, 9).translate(0, 0, 4.5);
export function exhaust(radius, x) {
  const material = new T.ShaderMaterial({
    uniforms: {
      power: { value: 0 },
      time: { value: 0 },
    },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
      varying vec3 localPos, eye;
      void main(){
        localPos = position;
        eye = (inverse(modelViewMatrix) * vec4(0.,0.,0.,1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec3 localPos, eye;
      uniform float time, power;
      void main(){
        vec3 ray = eye - localPos;
        if(ray.z <= 0.) discard;
        vec2 slope = ray.xy / ray.z;
        vec2 base = localPos.xy - slope * localPos.z;
        float r = length(base);
        float boost = smoothstep(.62, 1., power);
        float flicker = .035*sin(time*41.) + .025*sin(time*63.);
        float heat = .24 + .76*power + flicker;
        float reach = (.45 + power*6.2 + boost*1.65)*(1.+flicker);
        float angle = atan(base.y,base.x);
        float ribs = .5+.5*cos(angle*24.);
        float mouth = 1.-smoothstep(.88,1.,r);
        vec3 hot = mix(vec3(1.,.26,.045),vec3(.48,.72,1.),boost);
        vec3 light = hot*heat*(.34+.42*ribs)*mouth;
        light += hot*heat*.44*exp(-r*r*.85);
        light += vec3(1.,.78,.42)*heat*.8*exp(-r*r*3.);
        // Integrate a tapering, turbulent plume with compression bands.
        for(int i=0;i<16;i++){
          float u = (float(i)+.5)/16.;
          float z = u*reach;
          vec2 p = base + slope*z;
          if(dot(p,p)>2.25) continue;
          float phase = z*5.6-time*23.;
          p += u*.115*vec2(sin(phase+p.y*6.), cos(phase*1.31+p.x*5.));
          float band = .5+.5*cos(4.7*z+.24*sin(time*18.));
          float width = (.79-.46*u)*(.81+.19*band);
          float d = dot(p,p)/(width*width);
          float f = heat*(1.-smoothstep(.12,1.,u));
          vec3 outer = mix(vec3(.43,.14,.48),vec3(.045,.24,.92),boost);
          light += f * outer * exp(-d*1.1)*.34;
          light += f * vec3(1.,.88,.75) * exp(-d*4.)*(.065+.32*band);
        }
        gl_FragColor=vec4(1.-exp(-light*1.2),1.);
      }
    `,
  });
  const mesh = new T.Mesh(volume, material);
  mesh.scale.setScalar(radius * 0.85);
  mesh.position.set(x, 0, 7.16);
  mesh.visible = false;
  return mesh;
}
