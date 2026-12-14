/* OVA · Kapak sayfası – maket malzemelerine kapak ve pus yaması (açık "pafta" diline uygun).
 * maket.js'e dokunmaz: sahnedeki hazır malzemelerin onBeforeCompile'ına ek yapar (eskisini de çağırır).
 * Renk yalnızca veriye: kapağın altında kalan zemin veri rengine hafifçe boyanır, üstü kâğıt kalır.
 * Pus ve kapak yüzeyi TEMSİLİDİR; kapak yüksekliği ve PM10 gerçektir.
 */
import * as THREE from 'three';

/* Bütün yamalı malzemelerin paylaştığı uniform nesneleri */
export const ORTAK = {
  ovaKapakY: { value: 1260 },
  ovaRenk: { value: new THREE.Color('#3e7c6b') },   // o anki PM10'un veri rengi
  ovaPusRenk: { value: new THREE.Color('#b9a68a') },
  ovaPusYog: { value: 0 },
  ovaVurgu: { value: 0 },                            // kapak altı boyamanın şiddeti (geçişte yumuşakça açılır)
  // göreli risk katmanı (kapak-risk.js): R = bölge PM10 / 250, A = bina maskesi; kutu = (x0, kuzey0, genişlik, yükseklik) m
  ovaRisk: { value: new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat) },
  ovaRiskKutu: { value: new THREE.Vector4(0, 0, 1, 1) },
  ovaRiskAcik: { value: 0 },
};

const PUS_GLSL = `
  float ovaDerin = ovaKapakY - vOvaDunya.y;
  float ovaAlt = smoothstep(-1.0, 4.0, ovaDerin);
  float ovaUzak = smoothstep(600.0, 6000.0, length(vViewPosition));
  vec2 ovaUv = vec2((vOvaDunya.x - ovaRiskKutu.x) / ovaRiskKutu.z, (-vOvaDunya.z - ovaRiskKutu.y) / ovaRiskKutu.w);
  vec4 ovaR = texture2D(ovaRisk, ovaUv);
  float ovaOran = ovaR.r * 2.0;   // bölge ÷ istasyon
  vec3 ovaPal = ovaOran <= 0.75 ? vec3(0.243, 0.486, 0.420)
    : ovaOran <= 1.05 ? mix(vec3(0.243, 0.486, 0.420), vec3(0.788, 0.541, 0.141), (ovaOran - 0.75) / 0.3)
    : mix(vec3(0.788, 0.541, 0.141), vec3(0.784, 0.271, 0.180), min(1.0, (ovaOran - 1.05) / 0.4));
  float ovaIcerde = step(0.0, ovaUv.x) * step(ovaUv.x, 1.0) * step(0.0, ovaUv.y) * step(ovaUv.y, 1.0);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, ovaPal, ovaR.a * ovaIcerde * ovaRiskAcik * (0.6 + 0.4 * ovaVurgu) * (0.3 + 0.3 * smoothstep(0.9, 1.5, ovaOran)));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, ovaPusRenk, ovaAlt * ovaPusYog * (0.15 + 0.35 * ovaUzak));
  float ovaKalinlik = 0.6 + length(vViewPosition) * 0.0007;
  float ovaCizgi = exp(-pow(ovaDerin / ovaKalinlik, 2.0));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, ovaRenk * 0.85, ovaCizgi * ovaVurgu * 0.7);
`;

function yamala(mal) {
  if (mal.userData.ovaYamali) return;
  mal.userData.ovaYamali = true;
  const eski = mal.onBeforeCompile;
  mal.onBeforeCompile = (sh, r) => {
    if (eski) eski.call(mal, sh, r);
    Object.assign(sh.uniforms, ORTAK);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOvaDunya;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 ovaW = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          ovaW = instanceMatrix * ovaW;
        #endif
        vOvaDunya = (modelMatrix * ovaW).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vOvaDunya;
        uniform float ovaKapakY; uniform vec3 ovaRenk; uniform vec3 ovaPusRenk; uniform float ovaPusYog; uniform float ovaVurgu;
        uniform sampler2D ovaRisk; uniform vec4 ovaRiskKutu; uniform float ovaRiskAcik;`)
      .replace('#include <fog_fragment>', PUS_GLSL + '\n#include <fog_fragment>');
  };
  const eskiAnahtar = mal.customProgramCacheKey?.bind(mal);
  mal.customProgramCacheKey = () => (eskiAnahtar ? eskiAnahtar() : '') + '|ova2';
  mal.needsUpdate = true;
}

export function sahneyiYamala(sahne) {
  sahne.traverse((n) => {
    if (!n.isMesh || !n.material) return;
    for (const m of Array.isArray(n.material) ? n.material : [n.material]) if (m.isMeshStandardMaterial) yamala(m);
  });
}

/* Kapak: ovayı örten çok saydam yatay yüzey. Tepeden bakınca neredeyse görünmez, yandan bakınca belirir. */
export function kapakYuzeyi(boyut) {
  const mal = new THREE.ShaderMaterial({
    uniforms: { renk: ORTAK.ovaRenk, opak: { value: 0 }, zaman: { value: 0 } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 renk; uniform float opak; uniform float zaman; varying vec3 vW;
      void main(){
        vec3 v = normalize(cameraPosition - vW);
        float yatik = pow(1.0 - abs(v.y), 3.0);
        float uz = length(vW - cameraPosition);
        float yakin = smoothstep(80.0, 900.0, uz);
        float kenar = 1.0 - smoothstep(12000.0, 22000.0, length(vW.xz));
        float dalgalanma = 0.85 + 0.15 * sin(vW.x * 0.0012 + zaman * 0.2) * sin(vW.z * 0.0015 - zaman * 0.15);
        float a = (0.02 + 0.12 * yatik) * dalgalanma * yakin * kenar * opak;
        gl_FragColor = vec4(renk, clamp(a, 0.0, 0.14));
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(boyut, boyut).rotateX(-Math.PI / 2), mal);
  m.frustumCulled = false; m.renderOrder = 5;
  return m;
}
