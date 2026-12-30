// Port the street and building layout from the attributed OpenStreetMap data.
(function (BW) {
  'use strict';
  const DATA = BW.OPEN_MAPS, clamp = BW.U.clamp;
  BW.MAPS = [
    { id: 'harbor', name: 'BREAKWATER', place: 'Coastal district', desc: 'The original harbor streets.' },
    { id: 'dumbo', name: 'DUMBO BLOCKS', place: 'Brooklyn, NY · © OpenStreetMap contributors', desc: 'Community-mapped streets and building footprints, adapted for close-quarters play.' }
  ];

  function clipPolygon(points) {
    let output = points.map(p => [p[0], p[1]]);
    for (const [axis, bound, min] of [[0, -58, true], [0, 58, false], [1, -39, true], [1, 39, false]]) {
      const input = output; output = [];
      if (!input.length) break;
      const inside = p => min ? p[axis] >= bound : p[axis] <= bound;
      for (let i = 0; i < input.length; i++) {
        const a = input[i], b = input[(i + 1) % input.length], ai = inside(a), bi = inside(b);
        if (ai !== bi) { const t = (bound - a[axis]) / (b[axis] - a[axis]); output.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
        if (bi) output.push(b);
      }
    }
    if (output.length > 2 && Math.hypot(output[0][0] - output[output.length - 1][0], output[0][1] - output[output.length - 1][1]) < 0.01) output.pop();
    return output;
  }
  function clipSegment(a, b) {
    const dx = b[0] - a[0], dz = b[1] - a[1]; let lo = 0, hi = 1;
    for (const [p, q] of [[-dx, a[0] + 58], [dx, 58 - a[0]], [-dz, a[1] + 39], [dz, 39 - a[1]]]) {
      if (Math.abs(p) < 1e-8) { if (q < 0) return null; continue; }
      const t = q / p;
      if (p < 0) { if (t > hi) return null; lo = Math.max(lo, t); }
      else { if (t < lo) return null; hi = Math.min(hi, t); }
    }
    return [[a[0] + dx * lo, a[1] + dz * lo], [a[0] + dx * hi, a[1] + dz * hi]];
  }
  function footprint(points) {
    let axis = [1, 0], longest = 0;
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length], dx = b[0] - a[0], dz = b[1] - a[1], length = dx * dx + dz * dz;
      if (length > longest) { longest = length; const scale = Math.sqrt(length); axis = [dx / scale, dz / scale]; }
    }
    const yaw = Math.atan2(-axis[1], axis[0]), c = Math.cos(yaw), s = Math.sin(yaw);
    const local = points.map(p => [c * p[0] - s * p[1], s * p[0] + c * p[1]]);
    const u0 = Math.min(...local.map(p => p[0])), u1 = Math.max(...local.map(p => p[0])), v0 = Math.min(...local.map(p => p[1])), v1 = Math.max(...local.map(p => p[1]));
    return { x: c * (u0 + u1) / 2 + s * (v0 + v1) / 2, z: -s * (u0 + u1) / 2 + c * (v0 + v1) / 2, hx: (u1 - u0) / 2, hz: (v1 - v0) / 2, yaw };
  }

  BW.buildArena = function (id) {
    if (id === 'harbor') return BW.buildLevel();
    if (id !== 'dumbo') return BW.buildLevel();
    const meta = BW.MAPS.find(m => m.id === id), world = new BW.World();
    const L = { mapId: id, map: meta, world, boxes: [], props: [], panes: [], decals: [], spawns: [], flags: [], lamps: [], signs: [], barrels: [], wires: [], groundMat: 'slabs' };
    const add = (x, y, z, hx, hy, hz, mat, tint, yaw, solid) => {
      const b = { x, y, z, hx, hy, hz, mats: [mat, mat, mat, mat, mat, mat], tint: tint || [1, 1, 1], yaw: yaw || 0, lm: false, skip: [false, false, false, false, false, false] };
      L.boxes.push(b);
      if (solid !== false) b.col = world.add({ x, y, z, hx, hy, hz, yaw: yaw || 0, surf: BW.MATS[mat].surf });
      return b;
    };
    const toWorld = (box, u, v) => [box.x + Math.cos(box.yaw) * u + Math.sin(box.yaw) * v, box.z - Math.sin(box.yaw) * u + Math.cos(box.yaw) * v];
    world.add({ x: 0, y: -0.4, z: 0, hx: 60, hy: 0.4, hz: 41, surf: 'concrete' });
    for (const [x, z, hx, hz] of [[-60.5, 0, 0.5, 41], [60.5, 0, 0.5, 41], [0, -41.5, 60, 0.5], [0, 41.5, 60, 0.5]]) add(x, 3, z, hx, 3, hz, 'concrete');

    for (let i = 0; i < DATA.buildings.length; i++) {
      const source = DATA.buildings[i], poly = clipPolygon(Array.from({ length: source.points.length / 2 }, (_, n) => [source.points[n * 2], source.points[n * 2 + 1]]));
      if (poly.length < 3) continue;
      const b = footprint(poly); if (b.hx < 1.2 || b.hz < 1.1) continue;
      const floors = clamp(Math.round(source.levels || 4), 2, 6), height = floors * 1.72, mats = ['brick', 'plaster', 'concrete', 'stone'], mat = source.kind === 'commercial' ? 'brick' : source.kind === 'apartments' ? 'plaster' : mats[source.id % mats.length], shade = 0.90 + (source.id % 5) * 0.025;
      const tint = [shade, shade * (0.985 + i % 3 * 0.012), shade * (0.96 + i % 4 * 0.013)];
      add(b.x, height / 2, b.z, b.hx, height / 2, b.hz, mat, tint, b.yaw);
      add(b.x, height + 0.16, b.z, b.hx + 0.18, 0.16, b.hz + 0.18, 'stone', tint, b.yaw, false);
      if (b.hx > 5 && b.hz > 3) add(b.x, height + 0.55, b.z, Math.min(1.7, b.hx * 0.3), 0.4, Math.min(1.2, b.hz * 0.32), 'metal', [0.62, 0.65, 0.66], b.yaw, false);
      const count = clamp(Math.floor((b.hx * 2) / 2.8), 1, 7), rows = Math.min(floors, 5), winW = Math.min(0.9, b.hx * 0.48);
      for (let row = 0; row < rows; row++) {
        const y = 1.15 + row * 1.72; if (y > height - 0.45) break;
        for (let col = 0; col < count; col++) {
          const u = -b.hx + (col + 1) * b.hx * 2 / (count + 1);
          for (const side of [-1, 1]) { const p = toWorld(b, u, side * (b.hz + 0.035)); add(p[0], y, p[1], winW / 2, 0.48, 0.045, 'glassdark', [0.62, 0.78, 0.88], b.yaw, false); }
        }
        if (b.hz > 3.2) for (const side of [-1, 1]) {
          const p = toWorld(b, side * (b.hx + 0.035), 0);
          add(p[0], y, p[1], 0.045, 0.48, Math.min(0.72, b.hz * 0.35), 'glassdark', [0.62, 0.78, 0.88], b.yaw, false);
        }
      }
      if (source.kind === 'commercial' && b.hx > 3) {
        const p = toWorld(b, 0, -b.hz - 0.22);
        add(p[0], 2.15, p[1], Math.min(2.2, b.hx * 0.4), 0.08, 0.48, 'paint', [0.82, 0.72, 0.52], b.yaw, false);
      }
    }

    for (const road of DATA.roads) {
      const points = Array.from({ length: road.points.length / 2 }, (_, n) => [road.points[n * 2], road.points[n * 2 + 1]]);
      const width = road.kind === 'pedestrian' ? 2.8 : road.kind === 'service' ? 3.6 : 6.2;
      for (let i = 1; i < points.length; i++) {
        const clipped = clipSegment(points[i - 1], points[i]); if (!clipped) continue;
        const a = clipped[0], b = clipped[1], dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
        if (length < 0.8) continue;
        const yaw = Math.atan2(-dz, dx), cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2;
        add(cx, 0.006, cz, length / 2, 0.006, width / 2, road.kind === 'pedestrian' ? 'cobble' : 'asphalt', [0.76, 0.77, 0.77], yaw, false);
        if (road.kind !== 'pedestrian' && road.kind !== 'service' && length > 10) {
          for (let t = -length / 2 + 4; t < length / 2 - 2; t += 7) {
            const x = cx + Math.cos(yaw) * t, z = cz - Math.sin(yaw) * t;
            add(x, 0.019, z, 0.82, 0.003, 0.045, 'paint', [0.72, 0.66, 0.51], yaw, false);
          }
        }
      }
    }

    const cover = (x, z, hx, hz, mat, tint, yaw) => add(x, 0.78, z, hx, 0.78, hz, mat, tint, yaw);
    for (const [x, z, yaw] of [[-27, 18, 0], [22, 20, 0], [-23, -13, 0], [24, -12, 0], [35, 4, Math.PI / 2], [-44, -3, Math.PI / 2]]) cover(x, z, 1.35, 0.62, 'concrete', [0.84, 0.82, 0.77], yaw);
    L.spawns.push(
      ...[[-55, 16], [-52, 20], [-49, 24], [-53, 14], [-49, 28]].map(p => ({ team: 0, x: p[0], z: p[1], yaw: -Math.PI / 2 })),
      ...[[40, -24], [44, -20], [48, -16], [52, -12], [40, -4]].map(p => ({ team: 1, x: p[0], z: p[1], yaw: Math.PI / 2 }))
    );
    L.flags = [{ id: 'A', x: -44, z: 18 }, { id: 'B', x: 1, z: 20 }, { id: 'C', x: 47, z: -12 }];
    return L;
  };
})(globalThis.BW = globalThis.BW || {});
