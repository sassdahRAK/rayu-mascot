// Loads the rigged fox (assets/rayu.glb) and prepares it for the clips.
// The character faces +Z, character-left is +X, one unit is about a third of its height.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { toonMaterial, inkMaterial, look } from './look.js';
import { measure } from './ik.js';
import { buildExtras } from './extras.js';

const SIDES = ['L', 'R'];
// zero rotation of these joints means "arm hangs straight down", not the A-pose of the file
const HANG = /^(shoulder|twist|elbow|fore|wrist)[LR]$/;

export async function loadMascot(url, onProgress = () => {}) {
  const gltf = await new GLTFLoader().loadAsync(url, (e) => onProgress(e.total ? e.loaded / e.total : 0));
  const root = new THREE.Group();
  root.name = 'root';
  root.add(gltf.scene);
  root.updateMatrixWorld(true);

  const skins = [];
  gltf.scene.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); });
  const skeleton = skins[0].skeleton;
  const bones = Object.fromEntries(skeleton.bones.map((b) => [b.name, b]));

  const rig = { bones, face: {} };
  for (const n of Object.keys(bones)) if (n !== 'root') rig[n] = bones[n];
  rig.root = root;
  rig.tail = [1, 2, 3, 4, 5, 6].map((i) => bones['tail' + i]);
  for (const s of SIDES) {
    rig['fingers' + s] = [0, 1, 2].map((i) => [bones[`f${i}a${s}`], bones[`f${i}b${s}`]]);
    rig['thumb' + s] = [bones['tha' + s], bones['thb' + s]];
  }
  measure(rig);

  // give every joint a fixed holder that carries its rest transform, so that a joint at rest is all zeros
  rig.poseNodes = [];
  for (const b of skeleton.bones) {
    const holder = new THREE.Object3D();
    holder.name = b.name + '_at';
    holder.position.copy(b.position);
    if (!HANG.test(b.name)) holder.quaternion.copy(b.quaternion);
    b.parent.add(holder);
    holder.add(b);
    b.position.set(0, 0, 0);
    b.quaternion.identity();
    rig.poseNodes.push(b);
  }
  rig.poseNodes.push(root);

  // one skeleton for everything, two passes per mesh: paint and ink
  const meshes = [];
  for (const m of skins) {
    const map = m.material.map;
    map.anisotropy = 8;
    m.material.dispose();
    m.material = toonMaterial(map);
    m.bind(skeleton, m.bindMatrix);
    const ink = new THREE.SkinnedMesh(m.geometry, inkMaterial());
    ink.name = m.name + '_ink';
    ink.bind(skeleton, m.bindMatrix);
    ink.morphTargetInfluences = m.morphTargetInfluences;
    ink.morphTargetDictionary = m.morphTargetDictionary;
    m.frustumCulled = ink.frustumCulled = false; // clips move far away from the bind pose
    m.parent.add(ink);
    meshes.push(m);
  }
  const faceMesh = meshes.find((m) => m.morphTargetDictionary);
  rig.shapes = Object.keys(faceMesh.morphTargetDictionary);
  rig.faceWeights = faceMesh.morphTargetInfluences;
  rig.setShapes = (w) => {
    for (const k of rig.shapes) faceMesh.morphTargetInfluences[faceMesh.morphTargetDictionary[k]] = w[k] || 0;
  };

  const extras = buildExtras(root, rig, look);
  rig.extras = extras;
  resetRig(rig);
  return { root, rig, extras, meshes };
}

/** Put every joint back to rest and hide the clip extras (called before each clip update). */
export function resetRig(rig) {
  for (const n of rig.poseNodes) {
    n.position.set(0, 0, 0);
    n.rotation.set(0, 0, 0);
    n.scale.set(1, 1, 1);
  }
  rig.extras.hide();
}
