// Modèles low poly construits en code (aucun fichier externe, aucun logo).
// Convention : nez vers +X (la droite en vue de profil), aile/envergure sur Z, haut sur Y.
// Lumière unique gérée par la page de rendu : directionnelle haut-gauche.

const mat = (THREE, color, extra = {}) =>
  new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });

function shadowed(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// ---------- Avion gros porteur (inspiré A380, sans marque) ----------

const FUSELAGE_PROFILE = [
  // [x le long du fuselage, rayon, hauteur du centre (cône de queue relevé)]
  [-4.76, 0.1, 0.52],
  [-4.2, 0.34, 0.4],
  [-3.08, 0.6, 0.18],
  [-1.68, 0.78, 0.05],
  [0, 0.85, 0],
  [1.68, 0.85, 0],
  [3.08, 0.8, 0.03],
  [4.06, 0.6, 0.1],
  [4.55, 0.32, 0.2],
  [4.79, 0.06, 0.26],
];

function profileAt(x) {
  const pts = FUSELAGE_PROFILE;
  if (x <= pts[0][0]) return { r: pts[0][1], cy: pts[0][2] };
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) {
      const [x0, r0, c0] = pts[i - 1];
      const [x1, r1, c1] = pts[i];
      const t = (x - x0) / (x1 - x0);
      return { r: r0 + (r1 - r0) * t, cy: c0 + (c1 - c0) * t };
    }
  }
  const last = pts[pts.length - 1];
  return { r: last[1], cy: last[2] };
}

function fuselageGeometry(THREE) {
  const stations = 18;
  const radial = 12;
  const positions = [];
  const indices = [];
  const xMin = -4.76;
  const xMax = 4.79;
  for (let s = 0; s <= stations; s++) {
    const x = xMin + ((xMax - xMin) * s) / stations;
    const { r, cy } = profileAt(x);
    for (let k = 0; k < radial; k++) {
      const a = (k / radial) * Math.PI * 2;
      positions.push(x, cy + r * Math.sin(a), r * Math.cos(a));
    }
  }
  for (let s = 0; s < stations; s++) {
    for (let k = 0; k < radial; k++) {
      const a = s * radial + k;
      const b = s * radial + ((k + 1) % radial);
      const c = (s + 1) * radial + k;
      const d = (s + 1) * radial + ((k + 1) % radial);
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const flat = geo.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

function prismWing(THREE, { rootChord, tipChord, span, sweep, thickness }) {
  // Trapèze dans le plan XZ : extrudé en Y (épaisseur), pour une aile (+Z).
  const shape = new THREE.Shape();
  shape.moveTo(rootChord / 2, 0);
  shape.lineTo(rootChord / 2 - sweep, span);
  shape.lineTo(rootChord / 2 - sweep - tipChord, span);
  shape.lineTo(-rootChord / 2, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.rotateX(Math.PI / 2); // forme (x=corde, y=envergure) -> (x=corde, z=+envergure), épaisseur en Y
  geo.translate(0, thickness / 2, 0);
  return geo;
}

function buildEngine(THREE, tones) {
  const group = new THREE.Group();
  const bodyGeo = new THREE.CylinderGeometry(0.3, 0.37, 1.1, 10);
  bodyGeo.rotateZ(Math.PI / 2); // axe le long de X, admission devant (+X)
  const body = shadowed(new THREE.Mesh(bodyGeo, mat(THREE, tones.mid)));
  group.add(body);

  const intake = new THREE.Mesh(new THREE.CircleGeometry(0.27, 12), mat(THREE, tones.dark));
  intake.position.x = 0.56;
  intake.rotation.y = Math.PI / 2;
  group.add(intake);

  const fan = new THREE.Group();
  fan.position.x = 0.57;
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.44, 0.07), mat(THREE, tones.light));
    blade.rotation.x = (i * Math.PI) / 3;
    fan.add(blade);
  }
  fan.add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), mat(THREE, tones.mid)));
  group.add(fan);

  const pylon = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.09), mat(THREE, tones.mid)));
  pylon.position.set(-0.08, 0.42, 0);
  group.add(pylon);
  return group;
}

export function buildPlane(THREE) {
  const plane = new THREE.Group();
  const tones = { light: 0xf8fafc, mid: 0xdfe7ee, belly: 0x9fb0c3, wing: 0xb6c2d1, dark: 0x1e3a4c, blue: 0x2563eb, blueLight: 0x60a5fa, blueDark: 0x1e40af };

  const fuselage = shadowed(new THREE.Mesh(fuselageGeometry(THREE), mat(THREE, tones.mid)));
  plane.add(fuselage);

  // Pont supérieur : bosse allongée et affleurante sur les deux tiers avant.
  const deckGeo = new THREE.SphereGeometry(0.8, 12, 8);
  const deck = shadowed(new THREE.Mesh(deckGeo, mat(THREE, tones.light)));
  deck.scale.set(3.4, 0.42, 0.8);
  deck.position.set(1.1, 0.52, 0);
  plane.add(deck);

  // Vitres du poste de pilotage, devant le pont supérieur.
  for (const z of [-0.34, -0.12, 0.12, 0.34]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.17, 0.2), mat(THREE, tones.dark));
    win.position.set(3.55, 0.78, z);
    win.rotation.z = -0.5;
    plane.add(win);
  }

  // Hublots des deux ponts, des deux côtés.
  const windowGeo = new THREE.BoxGeometry(0.17, 0.11, 0.03);
  const windowMat = mat(THREE, tones.dark);
  for (const side of [1, -1]) {
    for (let x = -2.9; x <= 3.3; x += 0.3) {
      const { r, cy } = profileAt(x);
      if (r < 0.45) continue;
      const lower = new THREE.Mesh(windowGeo, windowMat);
      lower.position.set(x, cy + 0.12, side * (r * 0.99));
      plane.add(lower);
      if (x > -1.9 && x < 2.9) {
        const upper = new THREE.Mesh(windowGeo, windowMat);
        upper.position.set(x + 0.05, 0.66, side * 0.57);
        upper.rotation.x = side * 0.35;
        plane.add(upper);
      }
    }
  }

  // Ailes en flèche des deux côtés.
  const wingGeo = prismWing(THREE, { rootChord: 1.5, tipChord: 0.62, span: 2.65, sweep: 1.05, thickness: 0.1 });
  for (const side of [1, -1]) {
    const wing = shadowed(new THREE.Mesh(wingGeo, mat(THREE, tones.wing)));
    wing.scale.z = side;
    wing.position.set(-0.2, -0.38, 0.45 * side);
    plane.add(wing);

    // Winglet vertical en bout d'aile, chevauchant la corde du bout d'aile.
    const wingletShape = new THREE.Shape();
    wingletShape.moveTo(0, 0);
    wingletShape.lineTo(-0.5, 0.06);
    wingletShape.lineTo(-0.38, 0.55);
    wingletShape.lineTo(-0.05, 0.5);
    wingletShape.closePath();
    const wingletGeo = new THREE.ExtrudeGeometry(wingletShape, { depth: 0.07, bevelEnabled: false });
    const winglet = shadowed(new THREE.Mesh(wingletGeo, mat(THREE, tones.blueLight)));
    winglet.position.set(-0.5, -0.36, side * 3.06);
    plane.add(winglet);
  }

  // 4 réacteurs accrochés sous les ailes par des mâts (2 par aile).
  const engineTones = { light: 0xf1f5f9, mid: 0xcbd5e1, dark: 0x475569 };
  for (const side of [1, -1]) {
    for (const spanPos of [1.35, 2.25]) {
      const t = (spanPos - 0.45) / 2.65;
      const leadingX = -0.2 + 0.75 - 1.05 * t;
      const engine = buildEngine(THREE, engineTones);
      engine.position.set(leadingX - 0.5, -0.8, spanPos * side);
      plane.add(engine);
    }
  }

  // Dérive verticale en flèche, fixée sur le dessus de l'arrière.
  const finShape = new THREE.Shape();
  finShape.moveTo(-4.65, 0.5);
  finShape.lineTo(-3.3, 0.55);
  finShape.lineTo(-3.0, 1.85);
  finShape.lineTo(-4.15, 1.9);
  finShape.lineTo(-4.85, 0.85);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.12, bevelEnabled: false });
  finGeo.translate(0, 0, -0.06);
  const fin = shadowed(new THREE.Mesh(finGeo, mat(THREE, tones.blue)));
  plane.add(fin);
  const finFacet = new THREE.Mesh(new THREE.ShapeGeometry(finShape), mat(THREE, tones.blueLight));
  finFacet.scale.set(0.68, 0.68, 1);
  finFacet.position.set(-1.05, 0.42, 0.075);
  plane.add(finFacet);

  // Plans horizontaux arrière.
  const stabGeo = prismWing(THREE, { rootChord: 0.85, tipChord: 0.4, span: 1.15, sweep: 0.4, thickness: 0.07 });
  for (const side of [1, -1]) {
    const stab = shadowed(new THREE.Mesh(stabGeo, mat(THREE, tones.wing)));
    stab.scale.z = side;
    stab.position.set(-4.35, 0.62, 0.12 * side);
    plane.add(stab);
  }

  return plane;
}

// ---------- Voiture de sport (inspirée R8, sans marque) ----------

function buildWheel(THREE, side) {
  const wheel = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.26, 18);
  tireGeo.rotateX(Math.PI / 2);
  wheel.add(shadowed(new THREE.Mesh(tireGeo, mat(THREE, 0x111827))));
  const rimGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.28, 10);
  rimGeo.rotateX(Math.PI / 2);
  wheel.add(new THREE.Mesh(rimGeo, mat(THREE, 0xc7cedb)));
  const spokes = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.4, 0.29), mat(THREE, 0x4b5563));
    spoke.rotation.z = (i * Math.PI * 2) / 5;
    spokes.add(spoke);
  }
  wheel.add(spokes);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), mat(THREE, 0xe5e7eb));
  hub.position.z = side * 0.15;
  wheel.add(hub);
  wheel.userData.spokes = spokes;
  return wheel;
}

export function buildCar(THREE) {
  const car = new THREE.Group();
  const tones = { light: 0x38bdf8, mid: 0x0284c7, dark: 0x075985, glass: 0x10222e, trim: 0x0b1220 };

  // Silhouette de profil : avant court (+X), cabine reculée, arrière large.
  const body = new THREE.Shape();
  body.moveTo(-2.3, 0.34);
  body.lineTo(-2.34, 0.6);
  body.lineTo(-2.08, 0.84);
  body.lineTo(-0.85, 0.9);
  body.lineTo(0.3, 1.02);
  body.lineTo(0.85, 1.03);
  body.lineTo(0.98, 0.8);
  body.lineTo(1.85, 0.62);
  body.lineTo(2.3, 0.52);
  body.lineTo(2.34, 0.36);
  body.lineTo(1.74, 0.28);
  body.quadraticCurveTo(1.37, 0.78, 1.0, 0.28);
  body.lineTo(-0.98, 0.28);
  body.quadraticCurveTo(-1.35, 0.78, -1.72, 0.28);
  body.closePath();
  const bodyGeo = new THREE.ExtrudeGeometry(body, { depth: 1.5, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
  bodyGeo.translate(0, 0, -0.75);
  car.add(shadowed(new THREE.Mesh(bodyGeo, mat(THREE, tones.mid))));

  // Panneaux de carrosserie par-dessus, des deux côtés, tons selon la lumière (haut-gauche).
  const panel = (points, color, zSide) => {
    const shape = new THREE.Shape();
    points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
    shape.closePath();
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat(THREE, color));
    mesh.position.z = zSide * 0.83;
    if (zSide < 0) mesh.rotation.y = Math.PI;
    car.add(mesh);
    return mesh;
  };
  for (const side of [1, -1]) {
    panel([[1.0, 0.8], [1.85, 0.62], [1.92, 0.5], [1.05, 0.6]], tones.light, side); // capot avant court et clair
    panel([[0.35, 1.0], [0.85, 1.01], [0.98, 0.8], [0.6, 0.82]], tones.light, side); // toit avant
    panel([[0.42, 0.88], [0.82, 0.99], [0.62, 0.84]], tones.mid, side);
    panel([[-0.1, 0.9], [0.3, 1.0], [0.42, 0.88]], tones.dark, side); // montant arrière
    // Vitrage teinté, cabine reculée.
    panel([[0.42, 0.94], [0.8, 0.99], [0.95, 0.84], [0.55, 0.82]], tones.glass, side);
    // Lame latérale contrastée derrière la porte (signature R8).
    panel([[-0.15, 0.82], [-0.72, 0.78], [-0.8, 0.42], [-0.2, 0.4]], tones.trim, side);
    panel([[-0.15, 0.82], [-0.72, 0.78], [-0.68, 0.7], [-0.18, 0.74]], tones.light, side);
    // Hanche arrière large.
    panel([[-1.05, 0.86], [-2.05, 0.84], [-2.3, 0.62], [-2.25, 0.4], [-1.75, 0.42], [-1.7, 0.68]], tones.dark, side);
    // Bas de caisse dans l'ombre entre les roues.
    panel([[0.95, 0.3], [-0.95, 0.3], [-0.88, 0.42], [0.88, 0.42]], tones.dark, side);
  }

  // Cabine étroite posée sur la carrosserie (plus étroite que le corps) et pare-brise incliné.
  const cabin = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.2, 1.04), mat(THREE, tones.glass)));
  cabin.position.set(0.45, 0.97, 0);
  car.add(cabin);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 1.06), mat(THREE, tones.glass));
  windshield.position.set(1.0, 0.92, 0);
  windshield.rotation.z = -0.62;
  car.add(windshield);
  // Persiennes du capot moteur arrière, dans la pente du couvercle.
  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 1.15), mat(THREE, tones.trim));
    slat.position.set(-1.15 - i * 0.26, 0.87 - i * 0.008, 0);
    slat.rotation.z = 0.08;
    car.add(slat);
  }

  // Calandre hexagonale frontale sombre, à lamelles claires.
  const grilleGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.1, 6);
  grilleGeo.rotateZ(Math.PI / 2);
  const grille = new THREE.Mesh(grilleGeo, mat(THREE, tones.trim));
  grille.scale.set(1, 1, 1.9);
  grille.position.set(2.34, 0.48, 0);
  car.add(grille);
  for (const dy of [-0.07, 0.02, 0.11]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 0.72), mat(THREE, 0x9fb3c8));
    slat.position.set(2.4, 0.48 + dy, 0);
    car.add(slat);
  }
  // Phares avant, dans l'axe.
  for (const side of [1, -1]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.3), mat(THREE, 0xfef3c7));
    lamp.position.set(2.22, 0.6, side * 0.52);
    lamp.rotation.y = -side * 0.12;
    car.add(lamp);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.4), mat(THREE, 0xef4444));
    tail.position.set(-2.34, 0.66, side * 0.45);
    car.add(tail);
  }
  // Aileron arrière bas.
  const spoiler = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 1.35), mat(THREE, tones.dark)));
  spoiler.position.set(-2.18, 0.92, 0);
  spoiler.rotation.z = 0.16;
  car.add(spoiler);
  for (const side of [1, -1]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.06), mat(THREE, tones.trim));
    strut.position.set(-2.18, 0.8, side * 0.5);
    car.add(strut);
  }

  // Roues : avant x=+1.35, arrière x=-1.35, des deux côtés.
  car.userData.wheels = [];
  for (const x of [1.35, -1.35]) {
    for (const side of [1, -1]) {
      const well = new THREE.Mesh(new THREE.CircleGeometry(0.42, 18), mat(THREE, 0x05080c));
      well.position.set(x, 0.37, side * 0.74);
      if (side < 0) well.rotation.y = Math.PI;
      car.add(well);
      const wheel = buildWheel(THREE, side);
      wheel.position.set(x, 0.37, side * 0.72);
      car.add(wheel);
      car.userData.wheels.push(wheel);
    }
  }
  return car;
}
