// The footballers. loadSquad fetches the shared shapes and animations, make() builds one player and update() moves the body.
import * as THREE from 'three';
import { geometry, load } from './load.js';
import { paint } from './kit.js';
import { Player } from './player.js';
import { Skin } from './skin.js';

const LEVELS = [9, 26]; // m from the camera where a lighter body takes over
const LOGO = './brand/polystation-white.png';
// Ten people for look 0 to 9: skin, hair colour, hairstyle, stubble or beard 0..1, height
const LOOKS = [[1, 1, 'crop', .55, 1.04], [4, 0, 'curls', 0, 1.02], [0, 5, 'quiff', .3, .98], [2, 0, 'bun', .35, 1], [3, 0, 'none', .5, 1.01], [0, 4, 'crop', .2, 1.04], [2, 1, 'quiff', 0, .97], [5, 0, 'crop', .45, 1.03], [1, 2, 'long', .4, 1], [4, 0, 'mohican', .3, .99]];

export async function loadSquad({ url, renderer }) {
  const logo = new Image(); logo.src = LOGO; const [data] = await Promise.all([load(url), logo.decode(), document.fonts?.load('800 100px Oxanium').catch(() => {})]);
  const shapes = {}, made = [], bodies = [], shared = {}, eye = new THREE.Vector3(), spot = new THREE.Vector3();

  function make({ team, keeper, number, name, look }) {
    const [skin, hair, style, beard, height] = LOOKS[look % LOOKS.length], map = paint({ team, keeper, number, skin, hair, style, beard, logo, seed: look + team * 10 + 1 }), levels = shapes[style] ??= [0, 1, 2].map(l => geometry(data, style, l));
    const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .82 }), bones = new Skin(), mesh = new THREE.SkinnedMesh(levels[0], material), body = new Player(data, bones, height, look + team * 5, bodies, shared);
    mesh.bindMode = THREE.DetachedBindMode; mesh.bind(bones, new THREE.Matrix4()); mesh.boundingSphere = levels[0].boundingSphere; mesh.boundingBox = levels[0].boundingBox; mesh.castShadow = mesh.receiveShadow = true; mesh.name = `player ${name}`; mesh.scale.setScalar(height);
    let level = 0; mesh.onBeforeRender = (r, s, camera) => { const d = eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(spot.setFromMatrixPosition(mesh.matrixWorld)) * 2.4 / camera.projectionMatrix.elements[5]; level = LEVELS.filter(l => d >= l).length; }; // a long lens counts as standing closer
    for (const t of [map, bones.boneTexture]) renderer?.initTexture(t); bodies.push(body);
    const p = {
      root: mesh,
      moment(m) { body.moment(m); },
      update(dt, player, ball, state) { mesh.geometry = levels[level]; mesh.position.set(player.x, 0, player.z); mesh.rotation.y = -player.yaw; body.update(dt, player, ball, state); },
      dispose() { mesh.removeFromParent(); for (const t of [map, material, bones]) t.dispose(); },
    }; made.push(p); return p;
  }
  return { make, dispose() { for (const o of [...made, ...Object.values(shapes).flat()]) o.dispose(); made.length = bodies.length = 0; } };
}
