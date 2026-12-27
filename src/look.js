// The drawn look of the mascot: soft two-tone shading in the colours of the reference art
// plus an ink outline (inverted hull). Both passes share one skeleton and one geometry.
import * as THREE from 'three';

const vertexHead = /* glsl */ `
  #include <common>
  #include <morphtarget_pars_vertex>
  #include <skinning_pars_vertex>
  attribute vec4 _fx;               // x: ink width, y: unlit share (eyes, lashes), z: cheek and ear fur, w: direction of the tail's fur points
  varying vec2 vUv; varying vec3 vN; varying vec3 vP; varying vec3 vBind; varying vec4 vFx;`;
const vertexBody = /* glsl */ `
    vUv = uv; vFx = _fx; vBind = position;
    #include <beginnormal_vertex>
    #include <morphnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <defaultnormal_vertex>
    #include <begin_vertex>
    #include <morphtarget_vertex>
    #include <skinning_vertex>
    vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
    vN = normalize(transformedNormal);`;

export const look = {
  uKey: { value: new THREE.Vector3(-0.45, 0.62, 0.65).normalize() }, // light direction, fixed to the camera
  uShade: { value: new THREE.Color(0.565, 0.665, 0.82) },            // tint of the shaded side
  uRim: { value: new THREE.Color(0.10, 0.24, 0.62) },                // blue edge light on dark cloth
  uInk: { value: new THREE.Color('#13214a') },
  uWidth: { value: 0.0225 },                                         // outline in model units
  uPx: { value: 0.001 },                                             // size of one pixel at distance 1
  uBack: { value: 0.004 },                                           // pushes the hull back a little: no ink crumbs in shallow folds
  uBlush: { value: 0 },
};

export function toonMaterial(map) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, uKey: look.uKey, uShade: look.uShade, uRim: look.uRim, uBlush: look.uBlush },
    vertexShader: `${vertexHead}
      void main() { ${vertexBody}
        vP = mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      #include <common>
      uniform sampler2D map; uniform vec3 uKey, uShade, uRim; uniform float uBlush;
      varying vec2 vUv; varying vec3 vN; varying vec3 vP; varying vec3 vBind; varying vec4 vFx;
      void main() {
        vec3 base = texture2D(map, vUv).rgb;
        if (uBlush > 0.0) {
          vec3 q = (vec3(abs(vBind.x), vBind.yz) - vec3(0.315, 2.335, 0.36)) / vec3(0.105, 0.062, 0.16);
          base = mix(base, vec3(1.0, 0.36, 0.46), uBlush * 0.62 * exp(-dot(q, q)) * (1.0 - vFx.y));
        }
        vec3 n = normalize(vN), v = normalize(-vP);
        float d = dot(n, uKey);
        float k = mix(smoothstep(-0.55, 0.45, d), smoothstep(-0.06, 0.03, d), 0.38);
        k = mix(k, 1.0, vFx.y);
        vec3 c = base * mix(uShade, vec3(1.0), k);
        float edge = 1.0 - max(dot(n, v), 0.0), lum = dot(base, vec3(0.3, 0.59, 0.11)), lit = 1.0 - vFx.y;
        // the true slope of the surface: keeps the edge light out of stretched folds (armpits of raised arms)
        float turned = smoothstep(0.30, 0.70, 1.0 - abs(dot(normalize(cross(dFdx(vP), dFdy(vP))), v)));
        c += uRim * 0.55 * smoothstep(0.55, 0.95, edge) * turned * (1.0 - smoothstep(0.10, 0.45, lum)) * lit;
        c *= mix(vec3(1.0), uShade * 1.12, smoothstep(0.62, 1.0, edge) * smoothstep(0.35, 0.8, lum) * 0.7 * lit);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

export function inkMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, // three.js flips normals for BackSide, hence the minus below
    uniforms: { uInk: look.uInk, uWidth: look.uWidth, uPx: look.uPx, uBack: look.uBack },
    vertexShader: `uniform float uWidth, uPx, uBack; ${vertexHead}
      void main() { ${vertexBody}
        float px = -mv.z * uPx;
        float w = clamp(uWidth, 1.1 * px, 9.0 * px) * vFx.x * 1.5;
        #ifdef USE_SKINNING // fur points on the cheeks: no ink inside the face when they point at the camera
          vec3 across = normalize(normalMatrix * (skinMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
          w *= 1.0 - vFx.z * smoothstep(0.62, 0.86, abs(dot(across, normalize(mv.xyz))));
          if (vFx.w > 0.002) { // the same for fur points of the tail; w holds their angle in the plane the tail curves in
            float above = step(0.5, vFx.w), a = (vFx.w * 255.0 - 1.0 - 127.0 * above) / 126.0 * PI2;
            vec3 points = normalize(normalMatrix * (skinMatrix * vec4(0.788 * cos(a), sin(a), -0.616 * cos(a), 0.0)).xyz);
            w *= 1.0 - smoothstep(mix(0.35, 0.78, above), mix(0.70, 0.95, above), -dot(points, normalize(mv.xyz)));
          }
        #endif
        mv.xyz -= vN * w; vP = mv.xyz;
        gl_Position = projectionMatrix * (mv - vec4(0.0, 0.0, uBack, 0.0));
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uInk; varying vec4 vFx;
      void main() {
        if (vFx.x < 0.02) discard; // eyes, mouth and shallow folds are painted, not inked
        gl_FragColor = vec4(uInk, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Call before rendering: keeps the ink between about one and nine pixels wide at any zoom. */
export function fitInk(camera, pixelHeight) {
  look.uPx.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, pixelHeight);
}
