/**
 * WIDI Pro 3D Engine & Procedural Model Generator (v2)
 * Right-handed 3D orbit camera, backface culling, segmented Painter's sorting,
 * ground contact shadows, 3D slab baseplate, guaranteed z >= 0 resting physics,
 * footprint-aware procedural model generation, and official-style auto-grading.
 */
(function (global) {
  'use strict';

  // Seeded PRNG (Mulberry32)
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashSeedString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // Conflict-free WIDI color palette
  const COLORS = {
    RED: { code: 'RED', name: 'Red', hex: '#ef4444' },
    BLU: { code: 'BLU', name: 'Blue', hex: '#3b82f6' },
    YEL: { code: 'YEL', name: 'Yellow', hex: '#eab308' },
    GRN: { code: 'GRN', name: 'Green', hex: '#22c55e' },
    ORG: { code: 'ORG', name: 'Orange', hex: '#f97316' },
    PUR: { code: 'PUR', name: 'Purple', hex: '#a855f7' },
    WHT: { code: 'WHT', name: 'White', hex: '#f8fafc' },
    BLK: { code: 'BLK', name: 'Black', hex: '#334155' },
    PNK: { code: 'PNK', name: 'Pink', hex: '#ec4899' },
    TAN: { code: 'TAN', name: 'Tan/Wood', hex: '#d6b180' },
  };

  // Part catalog with clean, realistic dimensions & stackability flags
  const PART_TYPES = {
    brick2x4: { id: 'brick2x4', label: '2x4 Brick',       short: '2x4 brk', family: 'lego',  sx: 1.92, sy: 0.94, sz: 0.86, shape: 'brick',    stackable: true,  radius: 1.0 },
    brick2x2: { id: 'brick2x2', label: '2x2 Brick',       short: '2x2 brk', family: 'lego',  sx: 0.94, sy: 0.94, sz: 0.86, shape: 'brick',    stackable: true,  radius: 0.5 },
    plate1x4: { id: 'plate1x4', label: '1x4 Flat Plate',  short: '1x4 plt', family: 'lego',  sx: 1.92, sy: 0.54, sz: 0.34, shape: 'brick',    stackable: true,  radius: 1.0 },
    slope2x2: { id: 'slope2x2', label: '2x2 Wedge/Slope', short: '2x2 slp', family: 'lego',  sx: 0.94, sy: 0.94, sz: 0.86, shape: 'wedge',    stackable: false, radius: 0.5 },
    cyl1x1:   { id: 'cyl1x1',   label: 'Cylinder/Cup',    short: 'cyl',     family: 'all',   sx: 0.86, sy: 0.86, sz: 1.00, shape: 'cylinder', stackable: true,  radius: 0.45 },
    rodLong:  { id: 'rodLong',  label: 'Long Rod/Straw',  short: 'L-rod',   family: 'knex',  sx: 2.30, sy: 0.24, sz: 0.24, shape: 'rod',      stackable: false, radius: 1.15 },
    rodShort: { id: 'rodShort', label: 'Short Rod/Stick', short: 'S-rod',   family: 'knex',  sx: 1.40, sy: 0.24, sz: 0.24, shape: 'rod',      stackable: false, radius: 0.7 },
    hub:      { id: 'hub',      label: 'Connector Hub',   short: 'hub',     family: 'knex',  sx: 0.84, sy: 0.84, sz: 0.36, shape: 'octa',     stackable: true,  radius: 0.45 },
    cone:     { id: 'cone',     label: 'Cone/Pin',        short: 'cone',    family: 'craft', sx: 0.82, sy: 0.82, sz: 1.05, shape: 'cone',     stackable: false, radius: 0.45 },
    bead:     { id: 'bead',     label: 'Cube Bead',       short: 'bead',    family: 'craft', sx: 0.56, sy: 0.56, sz: 0.56, shape: 'box',      stackable: true,  radius: 0.32 },
    disc:     { id: 'disc',     label: 'Flat Disc/Plate', short: 'disc',    family: 'craft', sx: 1.75, sy: 1.75, sz: 0.24, shape: 'cylinder', stackable: true,  radius: 0.9 },
    arch:     { id: 'arch',     label: 'Flag / Fin Card', short: 'fin',     family: 'craft', sx: 1.15, sy: 0.16, sz: 0.92, shape: 'box',      stackable: false, radius: 0.6 },
  };

  // Vector & Color Helpers
  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }

  function shadeColor(hex, factor) {
    const [r, g, b] = hexToRgb(hex);
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    return `rgb(${clamp(r * factor)}, ${clamp(g * factor)}, ${clamp(b * factor)})`;
  }

  function vecSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function vecCross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
  }
  function vecDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function vecNorm(a) {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  }

  // Rotate local point around Y (tilt: lifts +X end upward when tilt > 0)
  // then around Z (yaw: 0° = 12:00/+Y, 90° = 3:00/+X, 180° = 6:00/-Y, 270° = 9:00/-X)
  function rotateLocal(p, yawDeg, tiltDeg) {
    let [x, y, z] = p;
    if (tiltDeg) {
      const tr = (tiltDeg * Math.PI) / 180;
      const ct = Math.cos(tr), st = Math.sin(tr);
      const nx = x * ct - z * st;
      const nz = x * st + z * ct;
      x = nx; z = nz;
    }
    const yr = ((90 - yawDeg) * Math.PI) / 180;
    const cy = Math.cos(yr), sy = Math.sin(yr);
    return [
      x * cy - y * sy,
      x * sy + y * cy,
      z,
    ];
  }

  // Build local raw geometry (faces with local vertices), then rotate, lift so minZ === 0,
  // and return { faces, height, minX, maxX, minY, maxY }
  function buildLocalMesh(part) {
    const spec = PART_TYPES[part.type] || PART_TYPES.brick2x2;
    const baseHex = (COLORS[part.color] || COLORS.BLU).hex;
    const yaw = part.yaw || 0;
    const tilt = part.tilt || 0;

    const rawFaces = [];
    const hx = spec.sx / 2;
    const hy = spec.sy / 2;
    const hz = spec.sz;

    function pushPoly(verts, hexOverride) {
      rawFaces.push({ verts, hex: hexOverride || baseHex });
    }

    // Add an axis-aligned box, optionally subdivided along X to prevent Painter's overlap
    function addBox(cx, cy, z0, sx, sy, sz, hexOverride, segsX = 1) {
      const segW = sx / segsX;
      for (let s = 0; s < segsX; s++) {
        const x0 = cx - sx / 2 + s * segW;
        const x1 = x0 + segW;
        const y0 = cy - sy / 2;
        const y1 = cy + sy / 2;
        const z1 = z0 + sz;
        // Outward CCW faces
        pushPoly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], hexOverride); // Top (+Z)
        pushPoly([[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]], hexOverride); // Bottom (-Z)
        pushPoly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], hexOverride); // Front (-Y)
        pushPoly([[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]], hexOverride); // Back (+Y)
        if (s === segsX - 1) {
          pushPoly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], hexOverride); // Right (+X)
        }
        if (s === 0) {
          pushPoly([[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], hexOverride); // Left (-X)
        }
      }
    }

    if (spec.shape === 'brick' || spec.shape === 'box') {
      const segsX = spec.sx >= 1.6 ? 2 : 1;
      addBox(0, 0, 0, spec.sx, spec.sy, spec.sz, null, segsX);
      if (spec.shape === 'brick') {
        const cols = spec.sx >= 1.6 ? 4 : 2;
        const rows = spec.sy >= 0.8 ? 2 : 1;
        const dx = spec.sx / cols;
        const dy = spec.sy / rows;
        for (let i = 0; i < cols; i++) {
          for (let j = 0; j < rows; j++) {
            const sxPos = -spec.sx / 2 + dx * (i + 0.5);
            const syPos = -spec.sy / 2 + dy * (j + 0.5);
            addBox(sxPos, syPos, spec.sz, 0.24, 0.24, 0.13);
          }
        }
      }
    } else if (spec.shape === 'rod') {
      // Subdivide rod into 3 body segments + crisp white pointing tip at +X end
      const tipLen = 0.28;
      const bodyLen = spec.sx - tipLen;
      addBox(-tipLen / 2, 0, 0, bodyLen, spec.sy, spec.sz, null, 3);
      addBox(spec.sx / 2 - tipLen / 2, 0, -0.02, tipLen, spec.sy + 0.04, spec.sz + 0.04, '#f8fafc', 1);
    } else if (spec.shape === 'wedge') {
      // High at -X, low sloped face toward +X (direction pointer!)
      const x0 = -hx, x1 = hx, y0 = -hy, y1 = hy, z0 = 0, z1 = hz, zLow = 0.22;
      pushPoly([[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]]); // Bottom
      pushPoly([[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]]); // Tall back (-X)
      pushPoly([[x1, y0, z0], [x1, y1, z0], [x1, y1, zLow], [x1, y0, zLow]]); // Short front (+X)
      pushPoly([[x0, y0, z1], [x1, y0, zLow], [x1, y1, zLow], [x0, y1, z1]]); // Sloped top
      pushPoly([[x0, y0, z0], [x1, y0, z0], [x1, y0, zLow], [x0, y0, z1]]); // Side -Y
      pushPoly([[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, zLow]]); // Side +Y
    } else if (spec.shape === 'cylinder' || spec.shape === 'octa') {
      const segs = 10;
      const r = hx;
      const topVerts = [];
      const botVerts = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        topVerts.push([Math.cos(a) * r, Math.sin(a) * r, hz]);
        botVerts.push([Math.cos(a) * r, Math.sin(a) * r, 0]);
      }
      pushPoly(topVerts);
      pushPoly([...botVerts].reverse());
      for (let i = 0; i < segs; i++) {
        const next = (i + 1) % segs;
        pushPoly([botVerts[i], botVerts[next], topVerts[next], topVerts[i]]);
      }
    } else if (spec.shape === 'cone') {
      const segs = 10;
      const r = hx;
      const apex = [0, 0, hz];
      const botVerts = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        botVerts.push([Math.cos(a) * r, Math.sin(a) * r, 0]);
      }
      pushPoly([...botVerts].reverse());
      for (let i = 0; i < segs; i++) {
        const next = (i + 1) % segs;
        pushPoly([botVerts[i], botVerts[next], apex]);
      }
    }

    // Rotate all vertices and compute exact bounding box
    let minZ = Infinity, maxZ = -Infinity;
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;

    const rotatedFaces = rawFaces.map((f) => {
      const rv = f.verts.map((v) => {
        const r = rotateLocal(v, yaw, tilt);
        if (r[0] < minX) minX = r[0];
        if (r[0] > maxX) maxX = r[0];
        if (r[1] < minY) minY = r[1];
        if (r[1] > maxY) maxY = r[1];
        if (r[2] < minZ) minZ = r[2];
        if (r[2] > maxZ) maxZ = r[2];
        return r;
      });
      return { verts: rv, hex: f.hex };
    });

    // Lift geometry so lowest rotated vertex ALWAYS sits at z = 0 (NEVER below the supporting plane!)
    const liftZ = -minZ;
    rotatedFaces.forEach((f) => {
      f.verts.forEach((v) => {
        v[2] += liftZ;
      });
    });

    return {
      faces: rotatedFaces,
      height: Math.max(0.15, maxZ - minZ),
      halfW: (maxX - minX) / 2,
      halfD: (maxY - minY) / 2,
      minX, maxX, minY, maxY,
    };
  }

  // Deterministic resting-height solver so stacked parts rest flush on top of lower parts
  // with ZERO floating gaps and ZERO parts dipping below Z = 0!
  function resolveSceneGeometry(parts) {
    const sorted = [...parts].sort((a, b) => (a.z - b.z));
    const resolved = [];

    for (const p of sorted) {
      const mesh = buildLocalMesh(p);
      const wx = p.x - 4.5;
      const wy = p.y - 4.5;
      const boxMinX = wx + mesh.minX + 0.06;
      const boxMaxX = wx + mesh.maxX - 0.06;
      const boxMinY = wy + mesh.minY + 0.06;
      const boxMaxY = wy + mesh.maxY - 0.06;

      let baseZ = 0;
      if (p.z > 0) {
        let supportTop = -1;
        for (const lower of resolved) {
          if (lower.part.z >= p.z) continue;
          const overlapX = boxMinX < lower.boxMaxX && boxMaxX > lower.boxMinX;
          const overlapY = boxMinY < lower.boxMaxY && boxMaxY > lower.boxMinY;
          if (overlapX && overlapY) {
            supportTop = Math.max(supportTop, lower.topZ);
          }
        }
        // Rest directly on top of supporting part; if none below (e.g. Doer placed floating L2), use discrete layer height
        baseZ = supportTop >= 0 ? supportTop : p.z * 0.86;
      }

      // Guarantee strictly above plane z = 0
      baseZ = Math.max(0, baseZ);

      resolved.push({
        part: p,
        mesh,
        wx,
        wy,
        baseZ,
        topZ: baseZ + mesh.height,
        boxMinX, boxMaxX, boxMinY, boxMaxY,
      });
    }
    return resolved;
  }

  // =========================================================================
  // INTERACTIVE 3D VIEWPORT CONTROLLER (Right-Handed Orbit Camera)
  // =========================================================================
  class Viewport3D {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      // Azimuth: 0° = Front (-Y), 90° = Right (+X), 180° = Back (+Y), 270° = Left (-X)
      this.yaw = options.yaw ?? 35;
      // Elevation above table plane: strictly [8°, 88°] so camera is ALWAYS above the table
      this.pitch = options.pitch ?? 34;
      this.zoom = options.zoom ?? 1.0;
      this.showGrid = options.showGrid ?? true;
      this.gridStyle = options.gridStyle || 'coords'; // 'coords' | 'clock'
      this.parts = [];
      this.ghostPart = null;
      this.highlights = {};
      this.hoverCell = null;
      this.onCameraChange = options.onCameraChange || null;
      this.onGridClick = options.onGridClick || null;

      this._dragging = false;
      this._moved = false;
      this._lastX = 0;
      this._lastY = 0;
      this._cam = null;

      this._bindEvents();
      this.resize();
      this.render();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(300, Math.round(rect.width || this.canvas.clientWidth || 560));
      const h = Math.max(260, Math.round(rect.height || this.canvas.clientHeight || 420));
      if (this.canvas.width !== w * dpr || this.canvas.height !== h * dpr) {
        this.canvas.width = w * dpr;
        this.canvas.height = h * dpr;
      }
      this.width = w;
      this.height = h;
      this.dpr = dpr;
    }

    setCamera(yaw, pitch, zoom, silent = false) {
      this.yaw = ((yaw % 360) + 360) % 360;
      this.pitch = Math.max(8, Math.min(88, pitch));
      if (typeof zoom === 'number') {
        this.zoom = Math.max(0.55, Math.min(2.2, zoom));
      }
      this.render();
      if (!silent && this.onCameraChange) {
        this.onCameraChange({ yaw: this.yaw, pitch: this.pitch, zoom: this.zoom });
      }
    }

    zoomBy(delta) {
      this.setCamera(this.yaw, this.pitch, this.zoom + delta);
    }

    setPreset(name) {
      if (name === 'iso') this.setCamera(35, 34, 1.0);
      else if (name === 'iso-back') this.setCamera(215, 34, 1.0);
      else if (name === 'front') this.setCamera(0, 14, 1.05);
      else if (name === 'back') this.setCamera(180, 14, 1.05);
      else if (name === 'right') this.setCamera(90, 14, 1.05);
      else if (name === 'left') this.setCamera(270, 14, 1.05);
      else if (name === 'top') this.setCamera(0, 88, 1.0);
    }

    setParts(parts, highlights = {}) {
      this.parts = parts || [];
      this.highlights = highlights || {};
      this.render();
    }

    setGhostPart(part) {
      this.ghostPart = part ? { ...part, isGhost: true } : null;
      this.render();
    }

    _bindEvents() {
      const c = this.canvas;
      c.addEventListener('pointerdown', (e) => {
        this._dragging = true;
        this._moved = false;
        this._lastX = e.clientX;
        this._lastY = e.clientY;
        c.setPointerCapture(e.pointerId);
      });
      c.addEventListener('pointermove', (e) => {
        if (this._dragging) {
          const dx = e.clientX - this._lastX;
          const dy = e.clientY - this._lastY;
          if (Math.abs(dx) > 2 || Math.abs(dy) > 2) this._moved = true;
          this._lastX = e.clientX;
          this._lastY = e.clientY;
          // Natural orbit: drag right rotates camera counter-clockwise (spins model right);
          // drag down raises camera elevation (looks more from top)
          this.setCamera(this.yaw - dx * 0.52, this.pitch + dy * 0.42, this.zoom);
        } else if (this.onGridClick) {
          const rect = c.getBoundingClientRect();
          const hit = this.pickGridCell(e.clientX - rect.left, e.clientY - rect.top);
          const prev = this.hoverCell;
          if ((hit && (!prev || prev.x !== hit.x || prev.y !== hit.y)) || (!hit && prev)) {
            this.hoverCell = hit;
            this.render();
          }
        }
      });
      c.addEventListener('pointerleave', () => {
        if (this.hoverCell) {
          this.hoverCell = null;
          this.render();
        }
      });
      c.addEventListener('pointerup', (e) => {
        if (this._dragging && !this._moved && this.onGridClick) {
          const rect = c.getBoundingClientRect();
          const hit = this.pickGridCell(e.clientX - rect.left, e.clientY - rect.top);
          if (hit) this.onGridClick(hit.x, hit.y);
        }
        this._dragging = false;
        try { c.releasePointerCapture(e.pointerId); } catch (_) {}
      });
      c.addEventListener('wheel', (e) => {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -0.07 : 0.07;
        this.setCamera(this.yaw, this.pitch, this.zoom + delta);
      }, { passive: false });
    }

    // Build exact right-handed orthonormal camera basis
    _computeCamera() {
      const az = (this.yaw * Math.PI) / 180;
      const el = (this.pitch * Math.PI) / 180;
      const dist = 16.5;
      const target = [0, 0, 1.0];

      const sinAz = Math.sin(az), cosAz = Math.cos(az);
      const sinEl = Math.sin(el), cosEl = Math.cos(el);

      // Camera position in world space
      const pos = [
        target[0] + dist * sinAz * cosEl,
        target[1] - dist * cosAz * cosEl,
        target[2] + dist * sinEl,
      ];

      // Orthonormal basis vectors
      const forward = [-sinAz * cosEl, cosAz * cosEl, -sinEl];
      const right = [cosAz, sinAz, 0];
      const up = [-sinAz * sinEl, cosAz * sinEl, cosEl];
      const focal = Math.min(this.width, this.height) * 1.24 * this.zoom;

      this._cam = { pos, target, forward, right, up, focal };
      return this._cam;
    }

    _project(worldPt) {
      const cam = this._cam || this._computeCamera();
      const vx = worldPt[0] - cam.pos[0];
      const vy = worldPt[1] - cam.pos[1];
      const vz = worldPt[2] - cam.pos[2];

      const camX = vx * cam.right[0] + vy * cam.right[1] + vz * cam.right[2];
      const camY = vx * cam.up[0] + vy * cam.up[1] + vz * cam.up[2];
      const camZ = vx * cam.forward[0] + vy * cam.forward[1] + vz * cam.forward[2];

      const safeZ = Math.max(1.5, camZ);
      const scale = cam.focal / safeZ;
      return {
        sx: this.width / 2 + camX * scale,
        sy: this.height / 2 - camY * scale,
        depth: camZ,
      };
    }

    // Exact ray-plane (Z = 0) intersection for accurate grid picking from any camera angle!
    pickGridCell(sx, sy) {
      const cam = this._cam || this._computeCamera();
      const ndcX = (sx - this.width / 2) / cam.focal;
      const ndcY = -(sy - this.height / 2) / cam.focal;

      // Ray direction in world space: forward + ndcX * right + ndcY * up
      const dir = [
        cam.forward[0] + ndcX * cam.right[0] + ndcY * cam.up[0],
        cam.forward[1] + ndcX * cam.right[1] + ndcY * cam.up[1],
        cam.forward[2] + ndcX * cam.right[2] + ndcY * cam.up[2],
      ];
      if (Math.abs(dir[2]) < 1e-5) return null;
      const t = -cam.pos[2] / dir[2];
      if (t <= 0) return null;

      const hitX = cam.pos[0] + dir[0] * t;
      const hitY = cam.pos[1] + dir[1] * t;
      const gx = Math.floor(hitX + 4) + 1;
      const gy = Math.floor(hitY + 4) + 1;
      if (gx >= 1 && gx <= 8 && gy >= 1 && gy <= 8) {
        return { x: gx, y: gy };
      }
      return null;
    }

    _drawPolyList(ctx, polyList) {
      for (const poly of polyList) {
        ctx.save();
        if (poly.alpha !== undefined && poly.alpha < 1) ctx.globalAlpha = poly.alpha;
        ctx.beginPath();
        ctx.moveTo(poly.proj[0].sx, poly.proj[0].sy);
        for (let i = 1; i < poly.proj.length; i++) {
          ctx.lineTo(poly.proj[i].sx, poly.proj[i].sy);
        }
        ctx.closePath();
        ctx.fillStyle = poly.fill;
        ctx.fill();
        if (poly.stroke) {
          ctx.strokeStyle = poly.stroke;
          ctx.lineWidth = poly.strokeWidth || 1;
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    _drawOrientationGizmo(ctx, cam) {
      const gx = 46;
      const gy = this.height - 46;
      const len = 24;

      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(gx, gy, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const axes = [
        { v: [1, 0, 0],  color: '#60a5fa', label: 'R' },
        { v: [0, -1, 0], color: '#34d399', label: 'F' },
        { v: [0, 1, 0],  color: '#94a3b8', label: 'BK' },
        { v: [0, 0, 1],  color: '#fbbf24', label: 'Z' },
      ];

      // Sort axes by depth so nearer axis arrows draw on top
      axes.forEach((a) => {
        a.dx = vecDot(a.v, cam.right);
        a.dy = -vecDot(a.v, cam.up);
        a.dz = vecDot(a.v, cam.forward);
      });
      axes.sort((a, b) => b.dz - a.dz);

      ctx.font = 'bold 9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      axes.forEach((a) => {
        const ex = gx + a.dx * len;
        const ey = gy + a.dy * len;
        ctx.strokeStyle = a.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.fillStyle = a.color;
        ctx.fillText(a.label, gx + a.dx * (len + 8), gy + a.dy * (len + 8));
      });
      ctx.restore();
    }

    render() {
      this.resize();
      const ctx = this.ctx;
      const cam = this._computeCamera();
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // Deep engineering slate background
      const bgGrad = ctx.createRadialGradient(
        this.width * 0.5, this.height * 0.35, 30,
        this.width * 0.5, this.height * 0.5, this.width * 0.78
      );
      bgGrad.addColorStop(0, '#1e293b');
      bgGrad.addColorStop(1, '#090f1d');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, this.width, this.height);

      // =========================================================
      // 1. DRAW 3D SOLID BASEPLATE SLAB (z = -0.34 to z = 0.0)
      //    Always strictly below z = 0, drawn first with backface culling!
      // =========================================================
      const B = 4.22;
      const slabZ0 = -0.34;
      const slabZ1 = 0.0;
      const slabSides = [
        { verts: [[-B, -B, slabZ0], [B, -B, slabZ0], [B, -B, slabZ1], [-B, -B, slabZ1]], fill: '#10b981', stroke: '#059669' }, // Front edge (-Y) EMERALD!
        { verts: [[B, B, slabZ0], [-B, B, slabZ0], [-B, B, slabZ1], [B, B, slabZ1]],     fill: '#1e3a8a', stroke: '#1d4ed8' }, // Back (+Y)
        { verts: [[B, -B, slabZ0], [B, B, slabZ0], [B, B, slabZ1], [B, -B, slabZ1]],     fill: '#172554', stroke: '#1e40af' }, // Right (+X)
        { verts: [[-B, B, slabZ0], [-B, -B, slabZ0], [-B, -B, slabZ1], [-B, B, slabZ1]], fill: '#172554', stroke: '#1e40af' }, // Left (-X)
        { verts: [[-B, -B, slabZ1], [B, -B, slabZ1], [B, B, slabZ1], [-B, B, slabZ1]],   fill: '#1e293b', stroke: '#3b82f6' }, // Top surface (z = 0)
      ];

      const visibleSlab = [];
      for (const sf of slabSides) {
        const e1 = vecSub(sf.verts[1], sf.verts[0]);
        const e2 = vecSub(sf.verts[2], sf.verts[0]);
        const normal = vecNorm(vecCross(e1, e2));
        const center = sf.verts.reduce((acc, v) => [acc[0] + v[0] / 4, acc[1] + v[1] / 4, acc[2] + v[2] / 4], [0, 0, 0]);
        const toCam = vecSub(cam.pos, center);
        if (vecDot(normal, toCam) <= 0) continue; // Backface cull!
        const proj = sf.verts.map((v) => this._project(v));
        const depth = proj.reduce((s, q) => s + q.depth, 0) / proj.length;
        visibleSlab.push({ proj, depth, fill: sf.fill, stroke: sf.stroke, strokeWidth: 1.2 });
      }
      visibleSlab.sort((a, b) => b.depth - a.depth);
      this._drawPolyList(ctx, visibleSlab);

      // =========================================================
      // 2. DRAW GRID LINES / CLOCK RING / HOVER CELL ON z = 0.002
      // =========================================================
      if (this.showGrid) {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.26)';
        ctx.lineWidth = 1;
        for (let i = -4; i <= 4; i++) {
          const a = this._project([i, -4, 0.002]);
          const b = this._project([i, 4, 0.002]);
          ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();

          const c = this._project([-4, i, 0.002]);
          const d = this._project([4, i, 0.002]);
          ctx.beginPath(); ctx.moveTo(c.sx, c.sy); ctx.lineTo(d.sx, d.sy); ctx.stroke();
        }

        // Hover cell highlight for Doer Builder
        if (this.hoverCell) {
          const hx0 = this.hoverCell.x - 5;
          const hy0 = this.hoverCell.y - 5;
          const hVerts = [
            [hx0, hy0, 0.004], [hx0 + 1, hy0, 0.004],
            [hx0 + 1, hy0 + 1, 0.004], [hx0, hy0 + 1, 0.004],
          ].map((v) => this._project(v));
          ctx.beginPath();
          ctx.moveTo(hVerts[0].sx, hVerts[0].sy);
          for (let i = 1; i < 4; i++) ctx.lineTo(hVerts[i].sx, hVerts[i].sy);
          ctx.closePath();
          ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
          ctx.fill();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        // Bright Front-Edge Emerald Indicator Bar (Side F = -Y)
        const fL = this._project([-4.1, -4.12, 0.005]);
        const fR = this._project([4.1, -4.12, 0.005]);
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(fL.sx, fL.sy); ctx.lineTo(fR.sx, fR.sy); ctx.stroke();

        // Compass & Grid Labels
        ctx.font = 'bold 11px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const lblF = this._project([0, -4.85, 0.01]);
        const lblBK = this._project([0, 4.85, 0.01]);
        const lblL = this._project([-4.85, 0, 0.01]);
        const lblR = this._project([4.85, 0, 0.01]);

        ctx.fillStyle = '#34d399';
        ctx.fillText(this.gridStyle === 'clock' ? 'FRONT (6:00)' : 'FRONT (F)', lblF.sx, lblF.sy);
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(this.gridStyle === 'clock' ? 'BACK (12:00)' : 'BACK (BK)', lblBK.sx, lblBK.sy);
        ctx.fillText(this.gridStyle === 'clock' ? '9:00 (L)' : 'LEFT (L)', lblL.sx, lblL.sy);
        ctx.fillText(this.gridStyle === 'clock' ? '3:00 (R)' : 'RIGHT (R)', lblR.sx, lblR.sy);

        if (this.gridStyle === 'coords') {
          ctx.fillStyle = 'rgba(203, 213, 225, 0.8)';
          ctx.font = '10px ui-monospace, monospace';
          for (let k = 1; k <= 8; k++) {
            const px = this._project([k - 4.5, -4.45, 0.01]);
            ctx.fillText(String(k), px.sx, px.sy);
            const py = this._project([-4.45, k - 4.5, 0.01]);
            ctx.fillText(String(k), py.sx, py.sy);
          }
        } else {
          // Crisp Clock Ring + Hour Ticks
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          for (let i = 0; i <= 48; i++) {
            const a = (i / 48) * Math.PI * 2;
            const p = this._project([Math.cos(a) * 3.85, Math.sin(a) * 3.85, 0.006]);
            if (i === 0) ctx.moveTo(p.sx, p.sy);
            else ctx.lineTo(p.sx, p.sy);
          }
          ctx.stroke();
        }
      }

      // =========================================================
      // 3. RESOLVE RESTING HEIGHTS & DRAW CONTACT SHADOWS ON z = 0.008
      // =========================================================
      const allParts = this.ghostPart ? [...this.parts, this.ghostPart] : this.parts;
      const resolvedItems = resolveSceneGeometry(allParts);

      for (const item of resolvedItems) {
        if (item.part.isGhost) continue;
        // Soft ground contact shadow under every part (grounds objects visually above the plane!)
        const rx = Math.max(0.28, item.mesh.halfW * 0.92);
        const ry = Math.max(0.28, item.mesh.halfD * 0.92);
        const shadowVerts = [];
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          shadowVerts.push(this._project([
            item.wx + Math.cos(a) * rx,
            item.wy + Math.sin(a) * ry,
            0.008,
          ]));
        }
        ctx.beginPath();
        ctx.moveTo(shadowVerts[0].sx, shadowVerts[0].sy);
        for (let i = 1; i < shadowVerts.length; i++) ctx.lineTo(shadowVerts[i].sx, shadowVerts[i].sy);
        ctx.closePath();
        ctx.fillStyle = item.baseZ === 0 ? 'rgba(2, 6, 23, 0.42)' : 'rgba(2, 6, 23, 0.20)';
        ctx.fill();
      }

      // =========================================================
      // 4. COLLECT VISIBLE FACES (BACKFACE CULLED + LIGHTING + DEPTH SORT)
      // =========================================================
      const lightDir = vecNorm([0.38, -0.42, 0.83]);
      const renderList = [];

      for (const item of resolvedItems) {
        const p = item.part;
        const hl = p.isGhost ? 'selected' : this.highlights[p.uid];
        const strokeCol = hl === 'match' ? '#10b981'
          : hl === 'error' ? '#f43f5e'
          : hl === 'selected' ? '#38bdf8'
          : 'rgba(15, 23, 42, 0.48)';
        const strokeW = hl ? 2.1 : 0.85;

        for (const f of item.mesh.faces) {
          // Translate local lifted vertices into world space (strictly z >= 0!)
          const worldVerts = f.verts.map((v) => [
            v[0] + item.wx,
            v[1] + item.wy,
            v[2] + item.baseZ,
          ]);

          const e1 = vecSub(worldVerts[1], worldVerts[0]);
          const e2 = vecSub(worldVerts[2], worldVerts[0]);
          const normal = vecNorm(vecCross(e1, e2));

          // Face centroid
          const n = worldVerts.length;
          let cx = 0, cy = 0, cz = 0;
          for (let i = 0; i < n; i++) {
            cx += worldVerts[i][0];
            cy += worldVerts[i][1];
            cz += worldVerts[i][2];
          }
          cx /= n; cy /= n; cz /= n;

          // Backface culling (skip interior/away-facing polygons on opaque solids!)
          const toCam = [cam.pos[0] - cx, cam.pos[1] - cy, cam.pos[2] - cz];
          if (!p.isGhost && vecDot(normal, toCam) <= 0.001) continue;

          const proj = worldVerts.map((v) => this._project(v));
          // True Euclidean distance from camera to face center (more accurate than planar Z for wide angles!)
          const euclidDist = Math.hypot(toCam[0], toCam[1], toCam[2]);
          // Tiny Z-elevation bias so touching stacked faces never z-fight (higher face draws after lower face)
          const sortKey = euclidDist - cz * 0.035;

          const diffuse = Math.max(0, vecDot(normal, lightDir));
          const hemi = 0.52 + 0.14 * normal[2]; // subtle sky/ground hemisphere fill
          const shade = Math.min(1.12, hemi + 0.42 * diffuse);

          renderList.push({
            proj,
            depth: sortKey,
            fill: shadeColor(f.hex, shade),
            stroke: strokeCol,
            strokeWidth: strokeW,
            alpha: p.isGhost ? 0.48 : 1.0,
          });
        }
      }

      // Painter's algorithm: farthest first, closest last
      renderList.sort((a, b) => b.depth - a.depth);
      this._drawPolyList(ctx, renderList);

      // 5. Draw live 3D Orientation Gizmo in bottom-left
      this._drawOrientationGizmo(ctx, cam);

      ctx.restore();
    }
  }

  // =========================================================================
  // FOOTPRINT-AWARE PROCEDURAL MODEL GENERATOR (NO COLLISIONS / NO FLOATING!)
  // =========================================================================
  function generateModel(seedStr, theme, difficulty) {
    const rng = mulberry32(hashSeedString(`${seedStr}|${theme}|${difficulty}`));
    const pick = (arr) => arr[Math.floor(rng() * arr.length)];
    const randInt = (min, max) => min + Math.floor(rng() * (max - min + 1));

    const targetCount = difficulty === 'intermediate' ? 12 : difficulty === 'advanced' ? 16 : 21;
    const decoyCount = difficulty === 'intermediate' ? 2 : difficulty === 'advanced' ? 4 : 6;

    const paletteAll = Object.keys(COLORS);
    const activeColors = difficulty === 'intermediate'
      ? ['RED', 'BLU', 'YEL', 'GRN', 'ORG', 'WHT']
      : ['RED', 'BLU', 'BLK', 'YEL', 'GRN', 'ORG', 'PUR', 'PNK'];

    const themeTypes = {
      lego: ['brick2x4', 'brick2x2', 'plate1x4', 'slope2x2', 'cyl1x1'],
      knex: ['hub', 'rodLong', 'rodShort', 'cyl1x1', 'bead'],
      mixed: ['disc', 'cyl1x1', 'brick2x2', 'rodLong', 'rodShort', 'cone', 'bead', 'arch', 'slope2x2'],
    };
    const pool = themeTypes[theme] || themeTypes.mixed;

    const parts = [];

    // Check if candidate part collides horizontally with any existing part on the same layer z,
    // stays inside the 8x8 baseplate bounds, and if z > 0 rests on a valid stackable part!
    function canPlace(cand) {
      const mesh = buildLocalMesh(cand);
      const wx = cand.x - 4.5;
      const wy = cand.y - 4.5;
      const minX = wx + mesh.minX;
      const maxX = wx + mesh.maxX;
      const minY = wy + mesh.minY;
      const maxY = wy + mesh.maxY;

      // Stay cleanly inside the 8x8 baseplate (-4.05 to +4.05)
      if (minX < -4.05 || maxX > 4.05 || minY < -4.05 || maxY > 4.05) return false;

      let hasValidSupport = cand.z === 0;
      for (const existing of parts) {
        const em = buildLocalMesh(existing);
        const ewx = existing.x - 4.5;
        const ewy = existing.y - 4.5;
        const eMinX = ewx + em.minX;
        const eMaxX = ewx + em.maxX;
        const eMinY = ewy + em.minY;
        const eMaxY = ewy + em.maxY;

        const overlapX = (minX + 0.08) < eMaxX && (maxX - 0.08) > eMinX;
        const overlapY = (minY + 0.08) < eMaxY && (maxY - 0.08) > eMinY;

        // No overlapping parts on the same discrete layer!
        if (existing.z === cand.z && overlapX && overlapY) {
          return false;
        }
        // For z > 0, check direct support on layer z - 1
        if (cand.z > 0 && existing.z === cand.z - 1 && overlapX && overlapY) {
          const eSpec = PART_TYPES[existing.type];
          if (!eSpec.stackable || existing.tilt > 0) return false;
          // Require candidate center to be supported over the lower piece
          if (wx >= eMinX - 0.25 && wx <= eMaxX + 0.25 && wy >= eMinY - 0.25 && wy <= eMaxY + 0.25) {
            hasValidSupport = true;
          }
        }
      }
      return hasValidSupport;
    }

    function tryAdd(type, color, x, y, z, yaw, tilt) {
      const cand = { uid: `T${parts.length + 1}`, type, color, x, y, z, yaw, tilt };
      if (!canPlace(cand)) return false;
      parts.push(cand);
      return true;
    }

    // 1. Anchor BASE + SPINE cleanly at center
    if (theme === 'lego') {
      tryAdd('brick2x4', pick(activeColors), 4, 4, 0, pick([0, 90]), 0);
      tryAdd('brick2x2', pick(activeColors), 4, 4, 1, pick([0, 90, 180, 270]), 0);
    } else if (theme === 'knex') {
      tryAdd('hub', 'WHT', 4, 4, 0, 0, 0);
      tryAdd('cyl1x1', pick(activeColors), 4, 4, 1, 0, 0);
    } else {
      tryAdd('disc', 'WHT', 4, 4, 0, 0, 0);
      tryAdd('cyl1x1', pick(activeColors), 4, 4, 1, 0, 0);
    }

    // 2. Build 2-3 cohesive sub-assemblies with clean spacing, valid stacking, and angled features
    const clusters = [
      { cx: 4, cy: 4 },
      { cx: randInt(2, 3), cy: randInt(2, 6) },
      { cx: randInt(6, 7), cy: randInt(2, 6) },
    ];

    let guard = 0;
    while (parts.length < targetCount && guard < 600) {
      guard++;
      const cluster = pick(clusters);
      const gx = Math.max(1, Math.min(8, cluster.cx + randInt(-2, 2)));
      const gy = Math.max(1, Math.min(8, cluster.cy + randInt(-2, 2)));

      // Determine whether to place on table (z=0) or stack onto an existing stackable column
      const stackCandidates = parts.filter((p) => p.x === gx && p.y === gy);
      let gz = 0;
      if (stackCandidates.length > 0) {
        const topPart = stackCandidates.reduce((a, b) => (a.z > b.z ? a : b));
        if (!PART_TYPES[topPart.type].stackable || topPart.z >= 3) continue;
        gz = topPart.z + 1;
      }

      const type = pick(pool);
      // Avoid putting huge discs on upper layers
      if (type === 'disc' && gz > 0) continue;

      const color = pick(activeColors);
      const allowedYaws = theme === 'lego'
        ? [0, 90, 180, 270]
        : [0, 45, 90, 135, 180, 225, 270, 315];
      const yaw = pick(allowedYaws);

      let tilt = 0;
      if ((type === 'rodLong' || type === 'rodShort') && rng() < (difficulty === 'intermediate' ? 0.4 : 0.6)) {
        tilt = pick([45, 90]);
      } else if (type === 'arch' && rng() < 0.25) {
        tilt = 45;
      }

      tryAdd(type, color, gx, gy, gz, yaw, tilt);
    }

    // 3. Build Decoy Parts for the Doer's Bag
    const decoys = [];
    for (let i = 0; i < decoyCount; i++) {
      decoys.push({
        type: pick(pool),
        color: pick(paletteAll),
      });
    }

    return {
      seed: seedStr,
      theme,
      difficulty,
      parts,
      decoys,
    };
  }

  // Format yaw degrees into Clock Face label
  function yawToClock(yaw) {
    const norm = ((yaw % 360) + 360) % 360;
    const map = {
      0: '12:00 (N)',
      45: '1:30 (NE)',
      90: '3:00 (E)',
      135: '4:30 (SE)',
      180: '6:00 (S)',
      225: '7:30 (SW)',
      270: '9:00 (W)',
      315: '10:30 (NW)',
    };
    return map[norm] || `${norm}°`;
  }

  function isYawSymmetric(type) {
    return type === 'cyl1x1' || type === 'cone' || type === 'disc' || type === 'bead' || type === 'hub';
  }
  function is180Symmetric(type) {
    return type === 'brick2x4' || type === 'plate1x4' || type === 'brick2x2' || type === 'arch';
  }

  function angleDiff(a, b, mod = 360) {
    const d = Math.abs(((a - b) % mod + mod) % mod);
    return Math.min(d, mod - d);
  }

  // Official-Style Auto-Grader
  function gradeBuild(targetParts, doerParts) {
    const usedDoer = new Set();
    const targetMatches = [];
    const targetHighlights = {};
    const doerHighlights = {};

    let partPts = 0;
    let posPts = 0;
    let orientPts = 0;

    const candidatePairs = [];
    targetParts.forEach((tp, ti) => {
      doerParts.forEach((dp, di) => {
        if (tp.type === dp.type && tp.color === dp.color) {
          const dist = Math.hypot(tp.x - dp.x, tp.y - dp.y, (tp.z - dp.z) * 1.2);
          const yawErr = isYawSymmetric(tp.type) ? 0
            : is180Symmetric(tp.type) ? angleDiff(tp.yaw, dp.yaw, 180)
            : angleDiff(tp.yaw, dp.yaw, 360);
          const tiltErr = Math.abs((tp.tilt || 0) - (dp.tilt || 0));
          const cost = dist * 10 + yawErr * 0.05 + tiltErr * 0.1;
          candidatePairs.push({ ti, di, dist, yawErr, tiltErr, cost });
        }
      });
    });

    candidatePairs.sort((a, b) => a.cost - b.cost);
    const matchedTargets = new Map();
    for (const pair of candidatePairs) {
      if (matchedTargets.has(pair.ti) || usedDoer.has(pair.di)) continue;
      matchedTargets.set(pair.ti, pair);
      usedDoer.add(pair.di);
    }

    targetParts.forEach((tp, ti) => {
      const m = matchedTargets.get(ti);
      if (!m) {
        targetHighlights[tp.uid] = 'error';
        targetMatches.push({
          target: tp,
          doer: null,
          status: 'missing',
          earned: 0,
          max: 4,
          note: 'Missing or wrong color/part',
        });
      } else {
        const dp = doerParts[m.di];
        partPts += 1;

        let pScore = 0;
        let oScore = 0;
        const notes = [];

        if (m.dist === 0) {
          pScore = 1.5;
        } else if (m.dist <= 1.25) {
          pScore = 0.75;
          notes.push(`Off by (${dp.x - tp.x}, ${dp.y - tp.y}, L${dp.z - tp.z})`);
        } else {
          notes.push(`Wrong pos (${dp.x},${dp.y},L${dp.z}) vs (${tp.x},${tp.y},L${tp.z})`);
        }

        if (m.yawErr === 0 && m.tiltErr === 0) {
          oScore = 1.5;
        } else if (m.tiltErr === 0 && m.yawErr <= 45) {
          oScore = 0.75;
          notes.push(`Yaw off ${m.yawErr}°`);
        } else {
          if (m.yawErr > 0) notes.push(`Yaw ${dp.yaw}° vs ${tp.yaw}°`);
          if (m.tiltErr > 0) notes.push(`Tilt ${dp.tilt}° vs ${tp.tilt}°`);
        }

        posPts += pScore;
        orientPts += oScore;
        const earned = 1 + pScore + oScore;
        const isPerfect = earned === 4;

        targetHighlights[tp.uid] = isPerfect ? 'match' : 'error';
        doerHighlights[dp.uid] = isPerfect ? 'match' : 'error';
        targetMatches.push({
          target: tp,
          doer: dp,
          status: isPerfect ? 'perfect' : 'partial',
          earned,
          max: 4,
          note: isPerfect ? 'Exact match' : notes.join('; '),
        });
      }
    });

    let extraCount = 0;
    doerParts.forEach((dp, di) => {
      if (!usedDoer.has(di)) {
        extraCount++;
        doerHighlights[dp.uid] = 'error';
      }
    });

    const maxScore = targetParts.length * 4;
    const rawScore = Math.max(0, partPts + posPts + orientPts - extraCount);
    const pct = maxScore > 0 ? Math.round((rawScore / maxScore) * 100) : 0;

    return {
      rawScore: Number(rawScore.toFixed(2)),
      maxScore,
      pct,
      partPts,
      posPts: Number(posPts.toFixed(2)),
      orientPts: Number(orientPts.toFixed(2)),
      extraCount,
      matches: targetMatches,
      targetHighlights,
      doerHighlights,
    };
  }

  // Generate an exemplary, lossless, rule-safe WIDI reference answer for any generated model
  function generateReferenceInstructions(model, style = 'shorthand') {
    if (!model || !Array.isArray(model.parts) || model.parts.length === 0) return '';
    const parts = model.parts;
    const isShort = style === 'shorthand';

    // Map cell+layer to part for naming the supporting piece beneath stacked layers
    const byColLayer = new Map();
    parts.forEach((p) => byColLayer.set(`${p.x},${p.y},${p.z}`, p));

    function axisLabel(yaw, shortMode) {
      const n = ((yaw % 180) + 180) % 180;
      if (n === 0) return shortMode ? 'axis F-BK (12:00-6:00)' : 'long axis running Front-to-Back (12:00 to 6:00)';
      if (n === 90) return shortMode ? 'axis L-R (9:00-3:00)' : 'long axis running Left-to-Right (9:00 to 3:00)';
      if (n === 45) return shortMode ? 'axis 1:30-7:30' : 'long axis diagonal from 7:30 to 1:30';
      if (n === 135) return shortMode ? 'axis 4:30-10:30' : 'long axis diagonal from 10:30 to 4:30';
      return shortMode ? `axis ${n}°` : `angled at ${n}°`;
    }

    function formatOrientation(p, shortMode) {
      const clock = yawToClock(p.yaw).split(' ')[0];
      const tilt = p.tilt || 0;

      if (p.type === 'rodLong' || p.type === 'rodShort') {
        if (tilt === 90) {
          return shortMode ? 'VERT 90° (wht tip U)' : 'standing straight vertical (90°) with white tip pointing UP';
        }
        const tiltTxt = tilt === 0
          ? (shortMode ? 'HOR' : 'flat horizontal (0°)')
          : (shortMode ? `tilt ${tilt}°U` : `tilted ${tilt}° upward`);
        return shortMode
          ? `wht tip pt ${clock}, ${tiltTxt}`
          : `white tip pointing toward ${clock}, ${tiltTxt}`;
      }

      if (p.type === 'slope2x2') {
        return shortMode
          ? `slope D twd ${clock}`
          : `sloping downward toward ${clock}`;
      }

      if (p.type === 'arch') {
        const tiltTxt = tilt > 0 ? (shortMode ? `, tilt ${tilt}°U twd ${clock}` : `, tilted ${tilt}° upward toward ${clock}`) : '';
        return axisLabel(p.yaw, shortMode) + tiltTxt;
      }

      if (isYawSymmetric(p.type)) {
        return '';
      }

      if (is180Symmetric(p.type)) {
        return p.type === 'brick2x2' ? '' : axisLabel(p.yaw, shortMode);
      }

      return shortMode ? `pt ${clock}` : `pointing toward ${clock}`;
    }

    function formatPartStep(num, p) {
      const spec = PART_TYPES[p.type] || PART_TYPES.brick2x2;
      const col = COLORS[p.color] || COLORS.BLU;
      const below = p.z > 0 ? byColLayer.get(`${p.x},${p.y},${p.z - 1}`) : null;
      const orient = formatOrientation(p, isShort);

      if (isShort) {
        const support = below ? ` (on ${COLORS[below.color].code} ${PART_TYPES[below.type].short})` : '';
        const orientPart = orient ? `, ${orient}` : '';
        return `${num}. ${col.code} ${spec.short}: PLC (${p.x},${p.y}) L${p.z}${support}${orientPart}.`;
      } else {
        const support = below
          ? ` stacked on top of the ${COLORS[below.color].name.toLowerCase()} ${PART_TYPES[below.type].label.toLowerCase()}`
          : (p.z === 0 ? ' flat on the baseplate' : ` at Layer ${p.z}`);
        const orientPart = orient ? `, ${orient}` : '';
        return `${num}. Place a ${col.name} ${spec.label} centered on grid cell (${p.x}, ${p.y}) at Layer ${p.z}${support}${orientPart}.`;
      }
    }

    // Group parts into logical WIDI hierarchy: [BASE], [SPINE], [SA1 Left], [SA2 Right], [SA3 Outer]
    const used = new Set();
    const sortBottomUp = (arr) => [...arr].sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);

    // Base anchor is the first part at L0 near center (4,4)
    const baseParts = parts.filter((p) => p.z === 0 && p.x === 4 && p.y === 4);
    if (baseParts.length === 0 && parts.length > 0) baseParts.push(parts[0]);
    baseParts.forEach((p) => used.add(p.uid));

    // Spine: remaining parts in central core (x in 3..5, y in 3..5)
    const spineParts = sortBottomUp(parts.filter((p) => !used.has(p.uid) && p.x >= 3 && p.x <= 5 && p.y >= 3 && p.y <= 5));
    spineParts.forEach((p) => used.add(p.uid));

    // SA1: Left Wing (x <= 3)
    const sa1Parts = sortBottomUp(parts.filter((p) => !used.has(p.uid) && p.x <= 3));
    sa1Parts.forEach((p) => used.add(p.uid));

    // SA2: Right Wing (x >= 6)
    const sa2Parts = sortBottomUp(parts.filter((p) => !used.has(p.uid) && p.x >= 6));
    sa2Parts.forEach((p) => used.add(p.uid));

    // SA3: Remaining outer front/back pieces
    const sa3Parts = sortBottomUp(parts.filter((p) => !used.has(p.uid)));
    sa3Parts.forEach((p) => used.add(p.uid));

    const lines = [];
    let stepNum = 1;

    if (isShort) {
      lines.push('[BASE] F = emerald bar (6:00). BEV grid (1,1) = F-L corner, (8,8) = BK-R. L0 = baseplate.');
    } else {
      lines.push('[BASE] Reference Frame: Keep the emerald bar toward you as FRONT (6:00). In Bird\'s-Eye View, grid cell (1,1) is front-left, X increases left-to-right (1 to 8), Y increases front-to-back (1 to 8), and Layer 0 rests directly on the table.');
    }
    baseParts.forEach((p) => lines.push(formatPartStep(stepNum++, p)));

    if (spineParts.length) {
      lines.push('');
      lines.push(isShort ? '[SPINE] Central core (build L0 up):' : '[SPINE] Central Core Assembly (build bottom-up):');
      spineParts.forEach((p) => lines.push(formatPartStep(stepNum++, p)));
    }

    if (sa1Parts.length) {
      lines.push('');
      lines.push(isShort ? '[SA1] Left wing (cols 1-3):' : '[SA1] Left Wing Sub-Assembly (columns 1 to 3):');
      sa1Parts.forEach((p) => lines.push(formatPartStep(stepNum++, p)));
    }

    if (sa2Parts.length) {
      lines.push('');
      lines.push(isShort ? '[SA2] Right wing (cols 6-8):' : '[SA2] Right Wing Sub-Assembly (columns 6 to 8):');
      sa2Parts.forEach((p) => lines.push(formatPartStep(stepNum++, p)));
    }

    if (sa3Parts.length) {
      lines.push('');
      lines.push(isShort ? '[SA3] Outer front/back details:' : '[SA3] Outer Front and Back Details:');
      sa3Parts.forEach((p) => lines.push(formatPartStep(stepNum++, p)));
    }

    // Final decoy-defense total part check
    lines.push('');
    lines.push(
      isShort
        ? `[CHECK] Total used = ${parts.length} parts ONLY. Ignore all remaining bag pieces (decoys).`
        : `[CHECK] Final Count Verification: Exactly ${parts.length} parts should be placed on the board. Leave any remaining pieces in the parts bin unused (decoys).`
    );

    return lines.join('\n');
  }

  global.WIDI3D = {
    COLORS,
    PART_TYPES,
    Viewport3D,
    generateModel,
    gradeBuild,
    yawToClock,
    resolveSceneGeometry,
    generateReferenceInstructions,
  };
})(window);
