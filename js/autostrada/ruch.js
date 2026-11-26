// Autostrada — kierowca po grafie (ruch uliczny, rywale, policja) i ruch uliczny.
// Kierowca jedzie po ścieżce pasa, na węźle przechodzi łącznikiem (rondo przeciwnie do ruchu wskazówek zegara)
// i wybiera następną krawędź funkcją choose. Zwalnia przed zakrętami zależnie od krzywizny.

const SPEED_LIMIT = { local: 9, street: 13, avenue: 15, highway: 25 };
const ACTIVE_R = 350;        // pełna logika tylko w tym promieniu od gracza

function randomChoose(d, nid, fromEdge) { const l = exits(nid, fromEdge); return l[Math.floor(Math.random() * l.length)]; }
function makeDriver(e, fwd, s, o) {
    o = o || {};
    const k = Math.min(o.k || 0, ROADS[e.kind].off.length - 1);
    const d = { path: lanePath(e, fwd, k), s, v: o.v || 0, vmax: o.vmax || 12, aLat: o.aLat || 3.5, k, choose: o.choose || randomChoose,
        x: 0, z: 0, h: 0, hint: 0, next: null, nextEdge: -1, wait: 0, hidden: false, mesh: o.mesh || null, shape: o.shape, offset: o.offset || 0 };
    d.s = clamp(s, 0, d.path.len - 0.1);
    driverPose(d, true);
    return d;
}
const _dp = { x: 0, z: 0, tx: 0, tz: 1, i: 0 };
function driverPose(d, snap, dt) {
    const o = pathAt(d.path, d.s, _dp, d.hint); d.hint = o.i;
    d.x = o.x - o.tz * d.offset; d.z = o.z + o.tx * d.offset;
    const goal = Math.atan2(o.tx, o.tz);
    d.h = snap ? goal : d.h + wrapAngle(goal - d.h) * Math.min(1, (dt || 0) * 10);
}
// wybór kolejnej krawędzi z wyprzedzeniem (żeby zwolnić przed skrętem)
function driverPlan(d) {
    if (d.path.conn || d.nextEdge >= 0) return;
    d.nextEdge = d.choose(d, d.path.to, d.path.e.id);
}
function driverAdvance(d, dist) {
    d.s += dist;
    let guard = 0;
    while (d.s >= d.path.len && guard++ < 6) {
        d.s -= d.path.len; d.hint = 0;
        if (d.path.conn) { d.path = d.next; d.next = null; if (d.onLane) d.onLane(d); }
        else {
            const lane = d.path, nid = lane.to;
            if (d.nextEdge < 0) driverPlan(d);
            const e = G.edges[d.nextEdge], fwd = e.a === nid, k = Math.min(d.k, ROADS[e.kind].off.length - 1);
            const out = lanePath(e, fwd, k);
            d.next = out; d.path = connector(G.nodes[nid], lane, out); d.nextEdge = -1;
        }
    }
}
// docelowa prędkość wynikająca z łuku przed autem i ze skrętu na węźle
const _la = { x: 0, z: 0, tx: 0, tz: 1, i: 0 }, _lb = { x: 0, z: 0, tx: 0, tz: 1, i: 0 };
function curveSpeed(d) {
    const p = d.path, aLat = d.aLat;
    pathAt(p, d.s, _la);
    const look = Math.min(p.len, d.s + 18);
    pathAt(p, look, _lb);
    let v = Infinity;
    const ang = Math.abs(wrapAngle(Math.atan2(_lb.tx, _lb.tz) - Math.atan2(_la.tx, _la.tz)));
    if (ang > 0.05) v = Math.sqrt(aLat * (look - d.s + 2) / ang);
    if (!p.conn) {
        const left = p.len - d.s;
        if (left < 45) {
            driverPlan(d);
            const e = G.edges[d.nextEdge], nid = p.to, fwd = e.a === nid, out = lanePath(e, fwd, Math.min(d.k, ROADS[e.kind].off.length - 1));
            const o2 = pathAt(out, 0, _lb), end = pathAt(p, p.len, {});
            const turn = Math.abs(wrapAngle(Math.atan2(o2.tx, o2.tz) - Math.atan2(end.tx, end.tz)));
            const node = G.nodes[nid];
            let vt = node.kind === "round" ? Math.sqrt(aLat * 11) : turn > 0.2 ? Math.sqrt(aLat * Math.max(6, 14 / turn)) : Infinity;
            if (node.e.length === 1) vt = Math.sqrt(aLat * 5);
            if (isFinite(vt)) v = Math.min(v, Math.sqrt(vt * vt + 2 * 5 * Math.max(0, left - 6))); // hamowanie 5 m/s²
        }
    } else {
        const n = G.nodes[p.node];
        if (n.kind === "round") v = Math.min(v, Math.sqrt(aLat * 11));
    }
    return v;
}

// ---------- ruch uliczny ----------
function spawnTraffic(R) {
    const civ = CIVIL[Math.floor(R() * CIVIL.length)];
    const mesh = buildCar(civ, { color: PALETTE[Math.floor(R() * PALETTE.length)] }, { simple: true });
    const edges = G.edges.filter((e) => e.path.len > 40);
    const e = edges[Math.floor(R() * edges.length)], fwd = R() < 0.5;
    const hw = e.kind === "highway";
    const d = makeDriver(e, fwd, R() * 30, { vmax: (hw ? 20 : 9) + R() * 6, k: hw ? (R() < 0.6 ? 1 : 0) : 0, mesh, shape: civ.shape, aLat: 3.2 });
    d.len = civ.shape.L;
    world.add(mesh);
    traffic.push(d);
    return d;
}
function vehicleAhead(d, list, dist) { // najbliższy pojazd na tym samym pasie przed d
    const fx = Math.sin(d.h), fz = Math.cos(d.h);
    let best = null, bd = dist;
    for (const o of list) {
        if (o === d || o.hidden || o.x == null) continue;
        const dx = o.x - d.x, dz = o.z - d.z;
        if (Math.abs(dx) > dist || Math.abs(dz) > dist) continue;
        const ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
        if (ahead > 0 && ahead < bd && side < 2.4 && Math.cos(o.h - d.h) > 0.3) { bd = ahead; best = o; }
    }
    return best ? { o: best, d: bd } : null;
}
function updateTraffic(dt) {
    const lim = mapSpec().fogFar + 60;
    traffic.forEach((t) => {
        if (t.removed) return;
        const far = Math.abs(t.x - P.x) > ACTIVE_R || Math.abs(t.z - P.z) > ACTIVE_R;
        if (t.hidden) { if (t.mesh) t.mesh.visible = false; return; }
        if (far) { driverAdvance(t, Math.min(t.vmax, SPEED_LIMIT[t.path.e ? t.path.e.kind : "street"] || 12) * dt); driverPose(t, true); t.v = t.vmax * 0.8; }
        else {
            const kind = t.path.e ? t.path.e.kind : t.next && t.next.e ? t.next.e.kind : "street";
            let target = Math.min(t.vmax, SPEED_LIMIT[kind] + (kind === "highway" ? 0 : 2), curveSpeed(t));
            // gracz na pasie przed autem
            const fx = Math.sin(t.h), fz = Math.cos(t.h), px = P.x - t.x, pz = P.z - t.z, ahead = px * fx + pz * fz, side = Math.abs(px * fz - pz * fx);
            if (ahead > 0 && ahead < 14 && side < 2.6) target = 0;
            const a = vehicleAhead(t, allVehicles(), 16);
            if (a) target = Math.min(target, a.d < 8 ? 0 : (a.o.v || 0) * 0.95);
            if (t.wait > 0) { t.wait -= dt; target = 0; }
            t.v += clamp(target - t.v, -9 * dt, 3.5 * dt);
            if (t.v < 0) t.v = 0;
            driverAdvance(t, t.v * dt);
            driverPose(t, !dt, dt);
        }
        if (t.mesh) {
            const vis = Math.abs(t.x - P.x) < lim && Math.abs(t.z - P.z) < lim;
            t.mesh.visible = vis;
            if (vis) {
                t.mesh.position.set(t.x, 0, t.z); t.mesh.rotation.y = t.h;
                const wr = t.mesh.userData.WR; t.mesh.userData.wheels.forEach((w) => { w.spinner.rotation.x += t.v * dt / wr; });
            }
        }
    });
}
let _veh = [];
function allVehicles() { _veh.length = 0; traffic.forEach((t) => { if (!t.hidden && !t.removed) _veh.push(t); }); raceRivals().forEach((r) => _veh.push(r)); policeUnits().forEach((p) => _veh.push(p)); return _veh; }
function forEachVehicle(fn) { allVehicles().slice().forEach(fn); roadblockCars().forEach(fn); }
