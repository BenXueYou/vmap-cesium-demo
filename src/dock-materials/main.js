/*! Adapted from fable52-fps-repro, a7e1df3 (demos/02-materials/index.html)
MIT License

Copyright (c) 2026 wquguru

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import * as THREE from "three";

export function mountDockMaterials(host, signal) {
  const Q = new URLSearchParams(location.search);
  const bar = host.querySelector("#bar");
  const cname = host.querySelector("#cname");
  const cdesc = host.querySelector("#cdesc");
  const loading = host.querySelector("#load");
  const lbar = host.querySelector("#lbar");
  const ltxt = host.querySelector("#ltxt");
  const V3 = THREE.Vector3,
    V2 = THREE.Vector2;
  /* ---------------------------------------------------------- utils */
  const cl = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const ss = (a, b, x) => {
    let t = cl((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const mix = (a, b, t) => a + (b - a) * t;
  function rng(a) {
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const R = rng(20261110);
  const N = 1024,
    MK = N - 1;
  function fbm(fx, fy, oct, seed) {
    const out = new Float32Array(N * N),
      r = rng(seed);
    let amp = 1;
    for (let o = 0; o < oct; o++) {
      const gx = fx << o,
        gy = fy << o;
      if (gx > N / 2 || gy > N / 2) break;
      const g = new Float32Array(gx * gy);
      for (let i = 0; i < g.length; i++) g[i] = r();
      const sx = gx / N,
        sy = gy / N;
      for (let y = 0; y < N; y++) {
        const fyv = y * sy,
          y0 = fyv | 0,
          ty = fyv - y0,
          y1 = (y0 + 1) % gy,
          wy = ty * ty * (3 - 2 * ty);
        for (let x = 0; x < N; x++) {
          const fxv = x * sx,
            x0 = fxv | 0,
            tx = fxv - x0,
            x1 = (x0 + 1) % gx,
            wx = tx * tx * (3 - 2 * tx);
          const a = g[y0 * gx + x0],
            b = g[y0 * gx + x1],
            c = g[y1 * gx + x0],
            d = g[y1 * gx + x1];
          out[y * N + x] +=
            amp * (a + (b - a) * wx + (c - a) * wy + (a - b - c + d) * wx * wy);
        }
      }
      amp *= 0.5;
    }
    let mn = 1e9,
      mx = -1e9;
    for (let i = 0; i < out.length; i++) {
      const v = out[i];
      if (v < mn) mn = v;
      if (v > mx) mx = v;
    }
    const k = 1 / (mx - mn);
    for (let i = 0; i < out.length; i++) out[i] = (out[i] - mn) * k;
    return out;
  }
  function worleyPts(c, seed) {
    const r = rng(seed),
      p = new Float32Array(c * c * 4);
    for (let i = 0; i < p.length; i++) p[i] = r();
    return p;
  }
  function worleyFn(c, seed) {
    const p = worleyPts(c, seed);
    const o = { f1: 0, f2: 0, id: 0, id2: 0 };
    return (u, v) => {
      u = (u - Math.floor(u)) * c;
      v = (v - Math.floor(v)) * c;
      const cx = u | 0,
        cy = v | 0;
      let f1 = 9,
        f2 = 9,
        bi = 0;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const X = cx + i,
            Y = cy + j,
            k = ((((Y % c) + c) % c) * c + (((X % c) + c) % c)) * 4;
          const dx = X + p[k] - u,
            dy = Y + p[k + 1] - v,
            d = dx * dx + dy * dy;
          if (d < f1) {
            f2 = f1;
            f1 = d;
            bi = k;
          } else if (d < f2) f2 = d;
        }
      o.f1 = Math.sqrt(f1);
      o.f2 = Math.sqrt(f2);
      o.id = p[bi + 2];
      o.id2 = p[bi + 3];
      return o;
    };
  }
  function worley(c, seed) {
    const f = worleyFn(c, seed),
      f1 = new Float32Array(N * N),
      f2 = new Float32Array(N * N),
      id = new Float32Array(N * N),
      id2 = new Float32Array(N * N);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const o = f(x / N, y / N),
          i = y * N + x;
        f1[i] = o.f1;
        f2[i] = o.f2;
        id[i] = o.id;
        id2[i] = o.id2;
      }
    return { f1, f2, id, id2 };
  }
  const sm = (f, x, y) => f[((y & MK) << 10) | (x & MK)];
  function bl(f, u, v) {
    u = (u - Math.floor(u)) * N;
    v = (v - Math.floor(v)) * N;
    const x0 = (u | 0) & MK,
      y0 = (v | 0) & MK,
      tx = u - (u | 0),
      ty = v - (v | 0),
      x1 = (x0 + 1) & MK,
      y1 = (y0 + 1) & MK;
    const a = f[(y0 << 10) | x0],
      b = f[(y0 << 10) | x1],
      c = f[(y1 << 10) | x0],
      d = f[(y1 << 10) | x1];
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  }
  // canvas -> Float32 mask, row 0 = bottom (matches DataTexture v)
  function canvasMask(W, H, draw) {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "#000";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#fff";
    g.strokeStyle = "#fff";
    draw(g);
    const d = g.getImageData(0, 0, W, H).data,
      o = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
      const s = (H - 1 - y) * W * 4,
        t = y * W;
      for (let x = 0; x < W; x++) o[t + x] = d[s + x * 4] / 255;
    }
    return o;
  }
  const FONT =
    '"Helvetica Neue","Arial Narrow",Arial,"Liberation Sans",sans-serif';
  function txt(g, s, x, y, h, o = {}) {
    g.save();
    g.translate(x, y);
    const k = h / 100;
    g.scale(k * (o.sx || 1), k * (o.sy || 1));
    if (o.rot) g.rotate(o.rot);
    g.font = (o.w || "bold") + " 100px " + (o.font || FONT);
    g.textAlign = o.al || "left";
    g.textBaseline = o.base || "alphabetic";
    if (o.ls && "letterSpacing" in g) g.letterSpacing = o.ls + "px";
    if (o.max) g.fillText(s, 0, 0, o.max / (k * (o.sx || 1)));
    else g.fillText(s, 0, 0);
    g.restore();
  }
  function blur(a, W, H, r) {
    const t = new Float32Array(W * H),
      k = 1 / (2 * r + 1);
    for (let y = 0; y < H; y++) {
      let s = 0;
      const o = y * W;
      for (let x = -r; x <= r; x++) s += a[o + cl(x, 0, W - 1)];
      for (let x = 0; x < W; x++) {
        t[o + x] = s * k;
        s += a[o + Math.min(x + r + 1, W - 1)] - a[o + Math.max(x - r, 0)];
      }
    }
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let y = -r; y <= r; y++) s += t[cl(y, 0, H - 1) * W + x];
      for (let y = 0; y < H; y++) {
        a[y * W + x] = s * k;
        s +=
          t[Math.min(y + r + 1, H - 1) * W + x] - t[Math.max(y - r, 0) * W + x];
      }
    }
    return a;
  }
  let maxAniso = 8;
  function dtex(data, W, H, srgb, rep = true) {
    const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = maxAniso;
    t.needsUpdate = true;
    return t;
  }
  function nrm(h, W, H, S, wrap = true) {
    const o = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) {
      const ym = wrap ? (y + H - 1) % H : Math.max(y - 1, 0),
        yp = wrap ? (y + 1) % H : Math.min(y + 1, H - 1);
      for (let x = 0; x < W; x++) {
        const xm = wrap ? (x + W - 1) % W : Math.max(x - 1, 0),
          xp = wrap ? (x + 1) % W : Math.min(x + 1, W - 1);
        const dx = (h[y * W + xp] - h[y * W + xm]) * S,
          dy = (h[yp * W + x] - h[ym * W + x]) * S,
          l = 1 / Math.sqrt(dx * dx + dy * dy + 1),
          i = (y * W + x) * 4;
        o[i] = (-dx * l * 0.5 + 0.5) * 255;
        o[i + 1] = (-dy * l * 0.5 + 0.5) * 255;
        o[i + 2] = (l * 0.5 + 0.5) * 255;
        o[i + 3] = 255;
      }
    }
    return dtex(o, W, H, false, wrap);
  }
  const B = (v) => (v < 0 ? 0 : v > 1 ? 255 : v * 255);
  const F = {},
    T = {};
  /* ---------------------------------------------------------- textures */
  function genNoise() {
    F.a = fbm(4, 4, 8, 11);
    F.b = fbm(8, 8, 7, 23);
    F.c = fbm(2, 2, 9, 37);
    F.f = fbm(64, 64, 4, 51);
    F.g = fbm(16, 16, 6, 77);
    F.sx = fbm(4, 128, 3, 91);
    F.sy = fbm(128, 4, 3, 93);
    F.w = worley(28, 5);
    F.w2 = worley(90, 9);
  }
  function genConcrete() {
    const h = new Float32Array(N * N),
      al = new Uint8Array(N * N * 4),
      orm = new Uint8Array(N * N * 4),
      wc = worleyFn(5, 91);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const i = y * N + x,
          lo = F.c[i],
          md = F.b[i],
          fi = F.f[i];
        const o = wc(
          x / N +
            (F.a[i] - 0.5) * 0.1 +
            (sm(F.g, x + 300, y + 700) - 0.5) * 0.025,
          y / N +
            (sm(F.a, x + 517, y + 131) - 0.5) * 0.1 +
            (sm(F.g, x + 90, y + 40) - 0.5) * 0.025,
        );
        const crack =
          ss(0.013, 0.003, o.f2 - o.f1) *
          ss(0.62, 0.72, sm(F.c, x + 200, y + 400));
        const pw = F.w2.f1[i],
          pid = F.w2.id[i],
          pit = pid > 0.965 ? ss(0.42, 0.1, pw) : 0,
          agg = pid < 0.3 ? ss(0.45, 0.2, pw) : 0;
        const broom = F.sx[i] - 0.5;
        const hh =
          0.5 +
          (lo - 0.5) * 0.3 +
          (md - 0.5) * 0.25 +
          (fi - 0.5) * 0.12 +
          broom * 0.08 -
          pit * 0.3 -
          crack * 0.5 +
          agg * 0.02;
        h[i] = hh;
        let c =
          0.5 +
          (lo - 0.5) * 0.2 +
          (md - 0.5) * 0.16 +
          (fi - 0.5) * 0.1 +
          broom * 0.04;
        c += agg * (F.w2.id2[i] - 0.55) * 0.13;
        const stain = ss(0.6, 0.82, sm(F.a, x + 640, y + 320)) * 0.35;
        c *= (1 - stain) * (1 - pit * 0.5) * (1 - crack * 0.75);
        const k = i * 4;
        al[k] = B(c * 1.02);
        al[k + 1] = B(c * 0.995);
        al[k + 2] = B(c * 0.95);
        al[k + 3] = B(hh + pit * 0.3);
        orm[k] = B(1 - pit * 0.5 - crack * 0.6);
        orm[k + 1] = B(0.88 + (fi - 0.5) * 0.16 - stain * 0.2);
        orm[k + 2] = 0;
        orm[k + 3] = 255;
      }
    T.concA = dtex(al, N, N, true);
    T.concO = dtex(orm, N, N, false);
    T.concN = nrm(h, N, N, 3.2);
  }
  const GS = 70; // ground size (m)
  const BASINS = [
    [0.7, 3.7, 2.4, 0.3],
    [-2.6, 6.6, 1.6, 0.24],
    [5.2, 5.4, 1.7, 0.26],
    [4.6, -0.4, 1.3, 0.22],
    [-6.2, 1.5, 1.9, 0.24],
    [1.5, 9, 2.6, 0.25],
    [-1.2, 1.3, 0.9, 0.2],
    [8, 1, 2, 0.22],
    [-8, 7, 2.2, 0.22],
  ];
  function genGroundMacro() {
    const d = new Uint8Array(N * N * 4);
    for (let py = 0; py < N; py++)
      for (let px = 0; px < N; px++) {
        const u = px / N,
          v = py / N,
          wx = (u - 0.5) * GS,
          wz = (0.5 - v) * GS;
        let hg =
          0.53 +
          (bl(F.a, u * 3 + 0.21, v * 3 + 0.63) - 0.5) * 0.5 +
          (bl(F.b, u * 3 + 0.3, v * 3 + 0.7) - 0.5) * 0.26;
        for (const b of BASINS) {
          const dx = wx - b[0],
            dz = wz - b[1];
          hg -= b[3] * Math.exp((-(dx * dx + dz * dz) / (b[2] * b[2])) * 1.4);
        }
        const k = (py * N + px) * 4;
        d[k] = B(hg);
        d[k + 1] = B(bl(F.c, u * 5 + 0.4, v * 5 + 0.1));
        d[k + 2] = B(bl(F.g, u * 2.5, v * 2.5 + 0.5));
        d[k + 3] = 255;
      }
    T.gMac = dtex(d, N, N, false, false);
    T.gMac.anisotropy = 1;
  }
  function genContainerDetail() {
    const d = new Uint8Array(N * N * 4),
      h = new Float32Array(N * N);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const i = y * N + x,
          fi = F.f[i],
          g = F.g[i];
        const pit = F.w2.id[i] > 0.45 ? ss(0.45, 0.08, F.w2.f1[i]) : 0;
        const k = i * 4;
        d[k] = B(0.5 + (g - 0.5) * 0.9 + (fi - 0.5) * 0.55);
        d[k + 1] = B(
          sm(F.b, x + 411, y + 97) * 0.6 + sm(F.f, x + 50, y + 900) * 0.4,
        );
        d[k + 2] = B(pit);
        d[k + 3] = 255;
        h[i] = g * 0.5 + fi * 0.35 - pit * 0.35 + F.b[i] * 0.2;
      }
    T.cDet = dtex(d, N, N, false);
    T.cNrm = nrm(h, N, N, 5);
  }
  // ISO 6346 check digit
  function iso6346(s) {
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      const c = s[i];
      let v;
      if (c >= "0" && c <= "9") v = +c;
      else {
        v = c.charCodeAt(0) - 55;
        v += Math.floor((v - 1) / 10);
      }
      sum += v * (1 << i);
    }
    return (sum % 11) % 10;
  }
  const BOXNO = "SLTU482915",
    BOXCK = iso6346(BOXNO);
  const CORR = {
    pitch: 0.278,
    fin: 0.07,
    slope: 0.068,
    fout: 0.072,
    depth: 0.036,
  };
  function genMacro(W, H, PL, PH, o) {
    const sx = W / PL,
      sy = H / PH,
      text = o.text ? canvasMask(W, H, (g) => o.text(g, sx, sy)) : null,
      r = rng(o.seed);
    const scr = canvasMask(W, H, (g) => {
      g.lineCap = "round";
      for (let i = 0; i < (o.scr || 60); i++) {
        const band = r() < 0.6 ? 0.25 + r() * 0.25 : r();
        let x = r() * W,
          y = H - band * H + (r() - 0.5) * 40,
          len = (40 + r() * r() * 900) * (sx / 350);
        g.globalAlpha = 0.25 + r() * 0.75;
        g.lineWidth = 1 + r() * r() * 7;
        g.beginPath();
        g.moveTo(x, y);
        const n = 4;
        for (let k = 1; k <= n; k++)
          g.lineTo(
            x + (len * k) / n,
            y + (r() - 0.5) * 5 + (r() - 0.5) * len * 0.04,
          );
        g.stroke();
      }
    });
    const rust = new Float32Array(W * H),
      d = new Uint8Array(W * H * 4),
      o1 = r(),
      o2 = r(),
      DEC = Math.exp(-0.693 / (0.2 * sy));
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x,
          u = x / W,
          v = y / H,
          xm = u * PL,
          ym = v * PH;
        const n1 = bl(F.a, xm * 0.36 + o1, ym * 0.36 + o2),
          n2 = bl(F.b, xm * 0.55 + o2, ym * 0.55 + o1),
          n3 = bl(F.g, xm * 0.9, ym * 0.9 + o1);
        let rr =
          0.185 + (n1 - 0.5) * 0.95 + (n2 - 0.5) * 0.5 + (n3 - 0.5) * 0.22;
        rr += 0.3 * Math.exp(-ym / 0.09) + 0.16 * Math.exp(-(PH - ym) / 0.05);
        if (o.corr) {
          const ph = xm % CORR.pitch,
            a = CORR.fin + CORR.slope,
            b = a + CORR.fout;
          const out = ph > a - 0.008 && ph < b + 0.008 ? 1 : 0;
          const edge = Math.min(Math.abs(ph - a), Math.abs(ph - b));
          rr += scr[i] * out * 0.42 + ss(0.012, 0.002, edge) * 0.1;
        } else {
          rr += scr[i] * 0.34;
          const ed = Math.min(xm, PL - xm);
          rr += 0.14 * Math.exp(-ed / 0.04);
          if (o.hot)
            for (const hx of o.hot)
              rr += 0.1 * Math.exp(-Math.abs(xm - hx) / 0.035);
        }
        rust[i] = rr;
        let gr =
          0.3 * bl(F.c, xm * 0.5, ym * 0.5) +
          0.55 *
            ss(0.5, 0.8, bl(F.sy, xm * 0.55, ym * 0.22 + o1)) *
            (0.35 + 0.65 * (1 - v)) +
          0.6 * Math.exp(-ym / 0.3) * n3;
        const k = i * 4;
        d[k] = B(rr);
        d[k + 1] = text ? B(text[i] * (0.72 + 0.28 * ss(0.28, 0.5, n3))) : 0;
        d[k + 3] = B(gr);
      }
    for (let x = 0; x < W; x++) {
      let s = 0;
      const cv = ss(0.3, 0.75, bl(F.g, (x / W) * PL * 1.7, 0.37 + o2));
      for (let y = H - 1; y >= 0; y--) {
        const i = y * W + x,
          src = ss(
            0.5,
            0.58,
            rust[i] +
              (bl(F.g, (x / W) * PL * 1.4, (y / H) * PH * 1.4) - 0.5) * 0.3,
          );
        s = Math.max(src * cv, s * DEC);
        d[i * 4 + 2] = B(s * s * (1 - src) * 0.9);
      }
    }
    return dtex(d, W, H, false, false);
  }
  function genContainerMacros() {
    T.mSide = genMacro(2048, 1024, 5.798, 2.34, {
      seed: 7,
      corr: true,
      scr: 90,
      text: (g, sx, sy) => {
        const t = (s, x, y, h, o = {}) =>
          txt(g, s, x * sx, y * sy, h * sy, {
            ...o,
            sx: (sx / sy) * (o.sx || 1),
          });
        // wave emblem + logo
        g.lineWidth = 0.055 * sy;
        g.lineCap = "round";
        for (let k = 0; k < 3; k++) {
          g.beginPath();
          for (let i = 0; i <= 40; i++) {
            const x = 0.42 + (i / 40) * 0.62,
              y =
                1.02 +
                k * 0.14 +
                Math.sin((i / 40) * Math.PI * 2 + k * 0.5) * 0.045;
            i ? g.lineTo(x * sx, y * sy) : g.moveTo(x * sx, y * sy);
          }
          g.stroke();
        }
        t("SALTLINE", 1.2, 1.42, 0.62, { ls: 4, sx: 0.92 });
        t("OCEAN CARRIERS", 1.23, 1.66, 0.13, { w: "600", ls: 14 });
        t(BOXNO.slice(0, 4) + " " + BOXNO.slice(4) + " ", 4.02, 0.36, 0.16, {
          ls: 3,
        });
        g.lineWidth = 0.014 * sy;
        g.strokeRect(5.36 * sx, 0.215 * sy, 0.15 * sx, 0.17 * sy);
        t("" + BOXCK, 5.435, 0.36, 0.14, { al: "center" });
        t("22G1", 4.02, 0.58, 0.16, { ls: 3 });
        t("MAX GROSS 30,480 KG", 4.02, 2.02, 0.07, { w: "600" });
        t("TARE 2,180 KG", 4.02, 2.13, 0.07, { w: "600" });
        g.fillRect(0.25 * sx, 0.3 * sy, 0.3 * sx, 0.2 * sy);
        g.fillStyle = "#000";
        t("CAUTION", 0.4, 0.385, 0.05, { al: "center" });
        t("2.6 M HIGH", 0.4, 0.455, 0.045, { al: "center" });
        g.fillStyle = "#fff";
      },
    });
    const DW = 2.178,
      DH = 2.3;
    T.mDoor = genMacro(2048, 2048, DW, DH, {
      seed: 19,
      scr: 40,
      hot: [0.3, 0.79, 1.39, 1.88],
      text: (g, sx, sy) => {
        const t = (s, x, y, h, o = {}) => txt(g, s, x * sx, y * sy, h * sy, o);
        t(
          BOXNO.slice(0, 4) + " " + BOXNO.slice(4) + " " + BOXCK,
          1.44,
          0.3,
          0.092,
          { max: 0.42 * sx },
        );
        t("22G1", 1.44, 0.43, 0.092);
        const rows = [
          ["MAX. GROSS", "30,480 KG", "67,200 LB"],
          ["TARE", "2,180 KG", "4,810 LB"],
          ["NET", "28,300 KG", "62,390 LB"],
          ["CU. CAP.", "33.2 CU.M", "1,172 CU.FT"],
        ];
        rows.forEach((rw, i) => {
          const y = 0.66 + i * 0.16;
          t(rw[0], 1.44, y, 0.042, { w: "600", max: 0.19 * sx });
          t(rw[1], 1.85, y, 0.042, { w: "600", al: "right" });
          t(rw[2], 1.85, y + 0.058, 0.042, { w: "600", al: "right" });
        });
        t("SALTLINE", 0.36, 0.3, 0.085, { max: 0.4 * sx });
        g.fillRect(0.34 * sx, 1.25 * sy, 0.42 * sx, 0.2 * sy);
        g.fillStyle = "#000";
        t("CAUTION", 0.55, 1.33, 0.05, { al: "center" });
        t("HIGH CUBE CLEARANCE", 0.55, 1.4, 0.026, { al: "center" });
        g.fillStyle = "#fff";
      },
    });
  }
  function genGalv() {
    const al = new Uint8Array(N * N * 4),
      orm = new Uint8Array(N * N * 4),
      h = new Float32Array(N * N),
      w = F.w;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const i = y * N + x,
          id = w.id[i],
          id2 = w.id2[i],
          th = id2 * Math.PI;
        const s =
          Math.sin(
            (x * Math.cos(th) + y * Math.sin(th)) * (1.1 + id * 0.8) +
              id * 40 +
              (F.f[i] - 0.5) * 7,
          ) *
            0.5 +
          0.5;
        const edge = ss(0.07, 0, w.f2[i] - w.f1[i]);
        const wr = ss(0.72, 0.86, F.a[i] * 0.65 + F.g[i] * 0.35),
          drip = ss(0.55, 0.85, F.sy[i]) * 0.12;
        let c =
          (0.76 + 0.065 * id + (s - 0.5) * 0.03) *
          (1 - edge * 0.1) *
          (1 - drip);
        const k = i * 4;
        al[k] = B(mix(c * 0.95, 0.74, wr));
        al[k + 1] = B(mix(c * 0.97, 0.74, wr));
        al[k + 2] = B(mix(c * 1.0, 0.72, wr));
        al[k + 3] = 255;
        orm[k] = 255;
        orm[k + 1] = B(
          mix(0.36 + 0.15 * id2 + (s - 0.5) * 0.05 + drip, 0.85, wr),
        );
        orm[k + 2] = B(mix(1, 0.2, wr));
        orm[k + 3] = 255;
        h[i] = id * 0.12 + s * 0.03 - edge * 0.1 + wr * F.f[i] * 0.4;
      }
    T.galA = dtex(al, N, N, true);
    T.galO = dtex(orm, N, N, false);
    T.galN = nrm(h, N, N, 1.0);
  }
  function genRubber() {
    const al = new Uint8Array(N * N * 4),
      orm = new Uint8Array(N * N * 4),
      h = new Float32Array(N * N),
      C = 128;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const i = y * N + x,
          row = (y / C) | 0,
          cx = ((x + (row & 1) * 64) % C) - 64,
          cy = (y % C) - 64,
          d = Math.hypot(cx, cy) / 64;
        const stud = ss(0.66, 0.52, d),
          fi = F.f[i],
          g = F.g[i];
        h[i] = stud * 0.7 + (fi - 0.5) * 0.07 + (g - 0.5) * 0.05;
        const dust =
            (1 - stud) * ss(0.35, 0.7, F.b[i]) * 0.55 +
            ss(0.7, 0.9, F.a[i]) * 0.25,
          scuff = ss(0.62, 0.8, sm(F.a, x + 333, y + 71)) * stud;
        let c = 0.165 + (g - 0.5) * 0.035 + scuff * 0.05;
        const k = i * 4;
        al[k] = B(mix(c, 0.36, dust));
        al[k + 1] = B(mix(c, 0.33, dust));
        al[k + 2] = B(mix(c * 1.03, 0.29, dust));
        al[k + 3] = 255;
        orm[k] = B(0.6 + 0.4 * stud);
        orm[k + 1] = B(
          0.72 - stud * 0.28 * (0.4 + g) + dust * 0.2 + (fi - 0.5) * 0.1,
        );
        orm[k + 2] = 0;
        orm[k + 3] = 255;
      }
    T.rubA = dtex(al, N, N, true);
    T.rubO = dtex(orm, N, N, false);
    T.rubN = nrm(h, N, N, 4);
  }
  function genTire() {
    const W = 2048,
      H = 512,
      al = new Uint8Array(W * H * 4),
      orm = new Uint8Array(W * H * 4),
      h = new Float32Array(W * H);
    const tx = canvasMask(W, H, (g) => {
      const s = "SALTLINE HD   11R22.5   TUBELESS RADIAL   LOAD RANGE H   ";
      for (const y of [H * 0.155, H * 0.845]) {
        for (let k = 0; k < 2; k++)
          txt(g, s, (k * W) / 2 + 20, y, 34, { sx: 1.25, max: W / 2 - 40 });
      }
      for (const y of [H * 0.07, H * 0.93])
        for (let k = 0; k < 4; k++)
          txt(g, "MADE FOR PORT SERVICE · 146/143 L", (k * W) / 4 + 30, y, 15, {
            w: "600",
            sx: 1.25,
          });
    });
    blur(tx, W, H, 1);
    const tri = (t) => Math.abs(t - Math.floor(t) - 0.5) * 2;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x,
          u = x / W,
          v = y / H,
          t = Math.abs(v - 0.5),
          fi = sm(F.f, x, y * 2),
          g = sm(F.g, x, y * 2);
        let hh,
          gro = 0;
        if (t < 0.2) {
          const zig = (tri(u * 56) - 0.5) * 0.022;
          for (const k of [-0.125, -0.042, 0.042, 0.125])
            gro = Math.max(gro, ss(0.014, 0.009, Math.abs(v - 0.5 - k - zig)));
          if (t > 0.14)
            gro = Math.max(
              gro,
              ss(
                0.1,
                0.06,
                Math.abs(tri(u * 84 + (v > 0.5 ? 0.5 : 0)) - 0.5) * 1,
              ),
            );
          else
            gro = Math.max(gro, ss(0.06, 0.03, tri(u * 112 + v * 14)) * 0.45);
          hh = 1 - gro;
          hh *= ss(0.2, 0.185, t) * 0.45 + 0.55;
        } else {
          hh =
            0.5 +
            tx[i] * 0.22 +
            ss(0.215, 0.225, t) *
              ss(0.255, 0.245, t) *
              (0.5 + 0.5 * Math.sin(v * H * 1.6)) *
              0.14 +
            ss(0.47, 0.49, t) * 0.15;
        }
        h[i] = hh + (fi - 0.5) * 0.05;
        const dust =
          gro * 0.5 * ss(0.3, 0.6, g) +
          ss(0.62, 0.85, bl(F.a, u * 4, v * 1)) * 0.35 +
          (t > 0.2 ? ss(0.6, 0.8, g) * 0.12 : 0);
        const c = 0.155 + (g - 0.5) * 0.03 + (t < 0.2 ? (1 - gro) * 0.02 : 0);
        const k = i * 4;
        al[k] = B(mix(c, 0.34, dust));
        al[k + 1] = B(mix(c, 0.31, dust));
        al[k + 2] = B(mix(c * 1.03, 0.27, dust));
        al[k + 3] = 255;
        orm[k] = B(1 - gro * 0.6);
        orm[k + 1] = B(
          0.62 +
            dust * 0.3 +
            (fi - 0.5) * 0.12 -
            (t < 0.2 ? (1 - gro) * 0.12 : 0),
        );
        orm[k + 2] = 0;
        orm[k + 3] = 255;
      }
    T.tireA = dtex(al, W, H, true);
    T.tireO = dtex(orm, W, H, false);
    T.tireN = nrm(h, W, H, 5);
  }
  function genWood() {
    const al = new Uint8Array(N * N * 4),
      orm = new Uint8Array(N * N * 4),
      h = new Float32Array(N * N);
    const kn = [
      [0.27, 0.31, 0.05],
      [0.74, 0.78, 0.036],
      [0.55, 0.08, 0.022],
    ];
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const i = y * N + x,
          u = x / N,
          v = y / N;
        let t =
            v * 17 +
            (bl(F.a, u, v * 2) - 0.5) * 2.2 +
            (bl(F.b, u * 2, v * 3) - 0.5) * 0.6,
          core = 0;
        for (const k of kn) {
          let du = u - k[0];
          du -= Math.round(du);
          let dv = v - k[1];
          dv -= Math.round(dv);
          const d = Math.hypot(du * 2.5, dv) / k[2];
          t +=
            1.6 *
              Math.exp(-d * d * 0.12) *
              (dv > 0 ? 1 : -1) *
              Math.min(1, d * 0.6) +
            ss(2.2, 0, d) * d * 1.4;
          core = Math.max(core, ss(1.05, 0.75, d));
        }
        const fr = t - Math.floor(t),
          late = fr * fr * fr * fr * ss(1, 0.93, fr),
          fib = F.sx[i] - 0.5,
          fib2 = sm(F.sx, x + 500, y * 3 + 77) - 0.5;
        const grey = ss(
          0.3,
          0.7,
          bl(F.c, u * 2 + 0.3, v * 3) * 0.7 + F.g[i] * 0.3,
        );
        const ck =
          ss(0.83, 0.9, sm(F.sx, x + 90, y + 300)) * ss(0.45, 0.6, F.b[i]);
        const dirt = ss(0.55, 0.85, bl(F.a, u * 3 + 0.5, v * 2 + 0.2)) * 0.4;
        let sh =
          (1 - late * 0.42) *
          (1 + fib * 0.3 + fib2 * 0.14) *
          (1 - ck * 0.7) *
          (1 - dirt);
        let r = mix(0.72, 0.5, grey) * sh,
          g = mix(0.57, 0.47, grey) * sh,
          b = mix(0.37, 0.43, grey) * sh;
        if (core > 0) {
          r = mix(r, 0.2, core);
          g = mix(g, 0.12, core);
          b = mix(b, 0.07, core);
        }
        const k = i * 4;
        al[k] = B(r);
        al[k + 1] = B(g);
        al[k + 2] = B(b);
        al[k + 3] = 255;
        h[i] =
          0.5 + late * 0.3 + fib * 0.22 + fib2 * 0.1 - ck * 0.7 - core * 0.12;
        orm[k] = B(1 - ck * 0.6);
        orm[k + 1] = B(
          0.74 - late * 0.12 + grey * 0.1 + fib * 0.12 - dirt * 0.1,
        );
        orm[k + 2] = 0;
        orm[k + 3] = 255;
      }
    T.woodA = dtex(al, N, N, true);
    T.woodO = dtex(orm, N, N, false);
    T.woodN = nrm(h, N, N, 3.5);
    // end grain
    const E = 512,
      ea = new Uint8Array(E * E * 4),
      eh = new Float32Array(E * E);
    for (let y = 0; y < E; y++)
      for (let x = 0; x < E; x++) {
        const i = y * E + x,
          u = x / E,
          v = y / E,
          dx = u + 0.35,
          dy = v - 0.5 + (bl(F.a, u * 0.5, v * 0.5) - 0.5) * 0.3,
          rr = Math.hypot(dx, dy) * 26 + (bl(F.b, u, v) - 0.5) * 1.2;
        const fr = rr - Math.floor(rr),
          late = fr * fr * fr,
          saw =
            (Math.sin((x + y * 0.35) * 0.45 + sm(F.g, x, y) * 4) * 0.5 + 0.5) *
            0.12,
          sp = sm(F.f, x * 2, y * 2) - 0.5;
        const ckk =
          ss(0.8, 0.9, bl(F.sx, Math.atan2(dy, dx) * 0.8, rr * 0.01)) * 0.5;
        const sh =
          (1 - late * 0.4) * (1 - saw) * (1 + sp * 0.25) * (1 - ckk) * 0.82;
        const k = i * 4;
        ea[k] = B(0.66 * sh);
        ea[k + 1] = B(0.53 * sh);
        ea[k + 2] = B(0.36 * sh);
        ea[k + 3] = 255;
        eh[i] = late * 0.3 + sp * 0.3 - saw - ckk;
      }
    T.endA = dtex(ea, E, E, true);
    T.endN = nrm(eh, E, E, 3);
  }
  function genPlate() {
    const W = 2048,
      H = 1024,
      r = rng(404);
    const hole = [
      [78, 78],
      [W - 78, 78],
      [78, H - 78],
      [W - 78, H - 78],
    ];
    const fields = [
      ["TYPE", "SPD-440/32", 110, 330, 960],
      ["SER. NO.", "027419", 1070, 1400, 1938],
      ["VOLTS", "440 V  3~", 110, 330, 960],
      ["AMPS", "32 A", 1070, 1400, 1938],
      ["IP", "56", 110, 330, 620],
      ["MASS KG", "84", 700, 960, 1240],
      ["YEAR", "1998", 1330, 1560, 1938],
    ];
    const fy = (i) => [470, 470, 620, 620, 770, 770, 770][i];
    const raised = canvasMask(W, H, (g) => {
      g.lineWidth = 12;
      g.strokeRect(34, 34, W - 68, H - 68);
      g.lineWidth = 4;
      g.strokeRect(56, 56, W - 112, H - 112);
      for (const p of hole) {
        g.beginPath();
        g.arc(p[0], p[1], 44, 0, 7);
        g.fill();
      }
      txt(g, "SALTLINE HARBOUR ENGINEERING", W / 2, 188, 104, {
        al: "center",
        ls: 6,
        max: W - 330,
      });
      txt(g, "SHORE POWER DISTRIBUTION UNIT", W / 2, 286, 58, {
        al: "center",
        w: "600",
        ls: 10,
      });
      g.fillRect(170, 326, W - 340, 6);
      fields.forEach((f, i) => {
        txt(g, f[0], f[2], fy(i) + 16, 44, { w: "600", ls: 2 });
        g.fillRect(f[3], fy(i) - 52, f[4] - f[3], 96);
      });
      txt(
        g,
        "PORT MERIDIAN WORKS  ·  BERTH 7  ·  DO NOT OPEN WHEN ENERGISED",
        W / 2,
        930,
        40,
        { al: "center", w: "600", ls: 3, max: W - 330 },
      );
    });
    const stamp = canvasMask(W, H, (g) => {
      fields.forEach((f, i) => {
        let x = f[3] + 26;
        for (const ch of f[1]) {
          g.save();
          g.translate(x, fy(i) + 26 + (r() - 0.5) * 7);
          g.rotate((r() - 0.5) * 0.07);
          g.font = 'bold 74px "Courier New",Courier,monospace';
          g.globalAlpha = 0.75 + r() * 0.25;
          g.fillText(ch, 0, 0);
          g.restore();
          x += 47 + (r() - 0.5) * 4;
        }
      });
    });
    const scr = canvasMask(W, H, (g) => {
      g.lineCap = "round";
      for (let i = 0; i < 110; i++) {
        const x = r() * W,
          y = r() * H,
          a = r() < 0.6 ? (r() - 0.5) * 0.6 : r() * 6.28,
          l = 30 + r() * r() * 700;
        g.globalAlpha = 0.2 + r() * 0.8;
        g.lineWidth = 0.8 + r() * r() * 3.5;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        g.stroke();
      }
    });
    const rs = Float32Array.from(raised);
    blur(raised, W, H, 2);
    blur(stamp, W, H, 1);
    const al = new Uint8Array(W * H * 4),
      orm = new Uint8Array(W * H * 4),
      h = new Float32Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x,
          u = x / W,
          v = y / H,
          ra = raised[i],
          st = stamp[i],
          sc = scr[i];
        const n1 = bl(F.a, u * 1.3, v * 0.65),
          n2 = bl(F.g, u * 2, v),
          fi = sm(F.f, x, y),
          br = sm(F.sx, x, y * 2) - 0.5;
        const ed = Math.min(x, y, W - x, H - y) / W;
        let hd = 9;
        for (const p of hole)
          hd = Math.min(hd, Math.hypot(x - p[0], y - p[1]) / W);
        const wear =
          (n1 - 0.5) * 1.1 +
          (n2 - 0.5) * 0.6 +
          (fi - 0.5) * 0.3 +
          0.55 * Math.exp(-ed / 0.012) +
          sc * 0.75 +
          0.3 * Math.exp(-hd / 0.03);
        const paint = (1 - ss(0.35, 0.65, ra)) * (1 - ss(0.5, 0.56, wear));
        const tarn = ss(
            0.42,
            0.7,
            n2 * 0.6 +
              bl(F.b, u * 3, v * 1.5) * 0.4 +
              (1 - ra) * 0.12 -
              sc * 0.4,
          ),
          verd =
            ss(
              0.72,
              0.86,
              bl(F.b, u * 2 + 0.5, v + 0.3) * 0.6 +
                fi * 0.25 +
                0.35 * Math.exp(-hd / 0.02) +
                0.2 * Math.exp(-ed / 0.008),
            ) *
            (1 - paint);
        let cr = mix(0.86, 0.52, tarn),
          cg = mix(0.69, 0.37, tarn),
          cb = mix(0.36, 0.17, tarn);
        const pol = 1 + br * 0.14;
        cr *= pol;
        cg *= pol;
        cb *= pol;
        cr = mix(cr, 0.3, verd);
        cg = mix(cg, 0.47, verd);
        cb = mix(cb, 0.4, verd);
        const dk = 1 - st * 0.75;
        cr *= dk;
        cg *= dk;
        cb *= dk;
        const pc = 0.075 + fi * 0.04 + ss(0.6, 0.9, n1) * 0.06;
        const k = i * 4;
        al[k] = B(mix(cr, pc, paint));
        al[k + 1] = B(mix(cg, pc, paint));
        al[k + 2] = B(mix(cb, pc * 1.05, paint));
        al[k + 3] = 255;
        orm[k] = B(1 - st * 0.5);
        orm[k + 1] = B(
          mix(
            mix(0.24 + br * 0.2 + (1 - ra) * 0.1, 0.55, tarn) + verd * 0.3,
            0.5 + fi * 0.15,
            paint,
          ) -
            sc * 0.08,
        );
        orm[k + 2] = B((1 - paint) * (1 - verd * 0.8));
        orm[k + 3] = 255;
        h[i] =
          ra * 1.0 -
          st * 0.7 +
          paint * 0.18 +
          (1 - ra) * (fi - 0.5) * 0.12 -
          sc * 0.25 +
          br * 0.05;
      }
    T.plA = dtex(al, W, H, true, false);
    T.plO = dtex(orm, W, H, false, false);
    T.plN = nrm(h, W, H, 2.2, false);
  }
  /* ---------------------------------------------------------- renderer */
  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    powerPreference: "high-performance",
  });
  host.prepend(renderer.domElement);
  const gl = renderer.getContext(),
    dbg = gl.getExtension("WEBGL_debug_renderer_info");
  const GPU = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : "unknown";
  const SOFT = /swiftshader|llvmpipe|software/i.test(GPU);
  let DPR = SOFT ? 1 : Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.NoToneMapping;
  maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene();
  const FOGC = new THREE.Color().setRGB(0.03, 0.04, 0.058);
  scene.fog = new THREE.FogExp2(FOGC, 0.02);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.03, 700);
  const M = {}; // materials
  const lampPos = new V3(-3.2, 6.45, 4.7);
  let plateWorld = new V3(),
    planarU,
    ground,
    sky;
  /* ---------------------------------------------------------- geometry helpers */
  function add(geo, mat, x = 0, y = 0, z = 0, parent = scene, sh = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = sh;
    m.receiveShadow = sh;
    parent.add(m);
    return m;
  }
  function boxUV(geo, w, h, d, tile, jit = true) {
    const uv = geo.attributes.uv,
      dm = [
        [d, h],
        [d, h],
        [w, d],
        [w, d],
        [w, h],
        [w, h],
      ];
    for (let f = 0; f < 6; f++) {
      const ou = jit ? R() : 0,
        ov = jit ? R() : 0;
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        uv.setXY(
          i,
          (uv.getX(i) * dm[f][0]) / tile + ou,
          (uv.getY(i) * dm[f][1]) / tile + ov,
        );
      }
    }
    return geo;
  }
  const tbox = (w, h, d, tile) =>
    boxUV(new THREE.BoxGeometry(w, h, d), w, h, d, tile);
  function uvS(geo, su, sv) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    return geo;
  }
  const tcyl = (r1, r2, hh, tile, seg = 24) =>
    uvS(
      new THREE.CylinderGeometry(r1, r2, hh, seg),
      (6.283 * Math.max(r1, r2)) / tile,
      hh / tile,
    );
  function corrGeo(len, hgt, c = CORR) {
    const seg = [
        [c.fin, 0],
        [c.slope, c.depth],
        [c.fout, c.depth],
        [c.slope, 0],
      ],
      pts = [[0, 0]];
    let x = 0,
      z = 0,
      i = 0;
    while (x < len - 1e-6) {
      const [dx, zt] = seg[i++ % 4],
        nx = Math.min(x + dx, len),
        t = (nx - x) / dx;
      z += (zt - z) * t;
      x = nx;
      pts.push([x, z]);
    }
    const P = [],
      Nn = [],
      U = [],
      I = [];
    for (let k = 0; k < pts.length - 1; k++) {
      const [a, za] = pts[k],
        [b, zb] = pts[k + 1],
        l = Math.hypot(b - a, zb - za),
        nx = -(zb - za) / l,
        nz = (b - a) / l,
        o = P.length / 3;
      P.push(
        a - len / 2,
        -hgt / 2,
        za,
        b - len / 2,
        -hgt / 2,
        zb,
        b - len / 2,
        hgt / 2,
        zb,
        a - len / 2,
        hgt / 2,
        za,
      );
      for (let q = 0; q < 4; q++) Nn.push(nx, 0, nz);
      U.push(a / len, 0, b / len, 0, b / len, 1, a / len, 1);
      I.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(Nn, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    return g;
  }
  /* ---------------------------------------------------------- materials */
  function std(a, n, o, opt = {}) {
    return new THREE.MeshStandardMaterial({
      map: a,
      normalMap: n,
      roughnessMap: o,
      metalnessMap: opt.metal ? o : null,
      aoMap: o,
      metalness: opt.metal ? 1 : 0,
      roughness: 1,
      normalScale: new V2(opt.ns || 1, opt.ns || 1),
      ...opt.x,
    });
  }
  function contMat(o) {
    const nm = T.cNrm.clone();
    nm.repeat.set(o.ds[0], o.ds[1]);
    nm.needsUpdate = true;
    const m = new THREE.MeshStandardMaterial({
      normalMap: nm,
      metalness: 0,
      roughness: 0.5,
      normalScale: new V2(1.3, 1.3),
    });
    const U = {
      tMac: { value: o.macro },
      tDet: { value: T.cDet },
      uMST: { value: new THREE.Vector4(...o.mst) },
      uDS: { value: new V2(...o.ds) },
      uPaint: { value: new THREE.Color(o.color || PAINT) },
      uTxt: { value: o.txt || 0 },
      uBias: { value: o.bias || 0 },
    };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vCUv;")
        .replace(
          "#include <project_vertex>",
          "#include <project_vertex>\nvCUv=uv;",
        );
      sh.fragmentShader = sh.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec2 vCUv;uniform sampler2D tMac,tDet;uniform vec4 uMST;uniform vec2 uDS;uniform vec3 uPaint;uniform float uTxt,uBias;float cRust;float cGr;",
        )
        .replace(
          "#include <map_fragment>",
          `{
      vec4 Mc=texture2D(tMac,vCUv*uMST.xy+uMST.zw);vec4 D=texture2D(tDet,vCUv*uDS);
      float rp=Mc.r+uBias+(D.r-0.5)*0.36;
      cRust=smoothstep(0.50,0.535,rp);float bl=smoothstep(0.41,0.50,rp)*(1.0-cRust);
      vec3 paint=uPaint*(0.82+0.36*D.g);
      float tx=smoothstep(0.42,0.56,Mc.g*uTxt+(D.r-0.5)*0.22);
      paint=mix(paint,vec3(0.74,0.74,0.70)*(0.85+0.3*D.g),tx);
      cGr=Mc.a;paint*=1.0-0.6*cGr;paint=mix(paint,vec3(0.06,0.05,0.04),cGr*0.25);
      paint=mix(paint,vec3(0.25,0.085,0.022),clamp(Mc.b*0.9,0.0,0.7));
      paint=mix(paint,paint*0.45+vec3(0.06,0.03,0.015),bl*0.75);
      vec3 ru=mix(vec3(0.055,0.022,0.012),vec3(0.40,0.15,0.04),D.g*D.g);ru=mix(ru,vec3(0.02,0.012,0.01),D.b*0.7);
      diffuseColor.rgb=mix(paint,ru,cRust);}`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          "float roughnessFactor=mix(0.26+0.4*cGr+0.12*texture2D(tDet,vCUv*uDS*2.3).r,0.93,cRust);",
        )
        .replace(
          "#include <normal_fragment_maps>",
          "vec3 cFlatN=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(cFlatN,normal,mix(0.1,1.0,cRust)));",
        );
    };
    m.customProgramCacheKey = () => "cont";
    return m;
  }
  const PAINT = 0x1c6a82;
  function buildMaterials() {
    M.galv = std(T.galA, T.galN, T.galO, { metal: true, ns: 0.6 });
    M.rubber = std(T.rubA, T.rubN, T.rubO, { ns: 1.5 });
    M.rubberPlain = new THREE.MeshStandardMaterial({
      color: 0x121212,
      roughness: 0.7,
    });
    M.tire = std(T.tireA, T.tireN, T.tireO, { ns: 2 });
    M.tireIn = new THREE.MeshStandardMaterial({
      color: 0x0c0c0c,
      roughness: 0.8,
      side: THREE.BackSide,
    });
    M.wood = std(T.woodA, T.woodN, T.woodO, {
      ns: 1.4,
      x: { vertexColors: true },
    });
    M.woodEnd = new THREE.MeshStandardMaterial({
      map: T.endA,
      normalMap: T.endN,
      roughness: 0.85,
      vertexColors: true,
    });
    M.plate = std(T.plA, T.plN, T.plO, { metal: true, ns: 1.6 });
    M.brass = new THREE.MeshStandardMaterial({
      color: 0x8a6a30,
      metalness: 1,
      roughness: 0.4,
    });
    M.steelDark = new THREE.MeshStandardMaterial({
      color: 0x2a2420,
      metalness: 0.7,
      roughness: 0.6,
    });
    M.black = new THREE.MeshStandardMaterial({
      color: 0x050505,
      roughness: 0.9,
    });
    M.housing = new THREE.MeshStandardMaterial({
      color: 0x30343a,
      metalness: 0.6,
      roughness: 0.45,
    });
  }
  /* ---------------------------------------------------------- scene objects */
  function buildSky() {
    sky = new THREE.Mesh(
      new THREE.SphereGeometry(500, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader:
          "varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
        fragmentShader: `varying vec3 vD;
    float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
    float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+7.1;a*=.5;}return s;}
    void main(){vec3 d=normalize(vD);float h=d.y;vec3 hor=vec3(${FOGC.r.toFixed(3)},${FOGC.g.toFixed(3)},${FOGC.b.toFixed(3)});
      vec3 zen=vec3(.012,.022,.046);vec3 c=mix(hor,zen,pow(clamp(h,0.,1.),.5));
      vec2 q=d.xz/(abs(h)+.22);float cl=fb(q*1.3);cl=smoothstep(.35,.8,cl);
      c+=cl*vec3(.028,.036,.055)*smoothstep(-.02,.3,h);
      c+=cl*vec3(.11,.055,.018)*exp(-max(h,0.)*5.)*(.6+.4*ns(d.xz*3.));
      c+=vec3(.05,.028,.01)*exp(-abs(h)*9.);
      if(h<0.)c=mix(c,vec3(.012,.013,.015),smoothstep(0.,-.06,h));
      gl_FragColor=vec4(c,1.);}`,
      }),
    );
    sky.frustumCulled = false;
    scene.add(sky);
  }
  function buildGround() {
    T.concA.repeat.set(GS / 2.6, GS / 2.6);
    T.concN.repeat.copy(T.concA.repeat);
    T.concO.repeat.copy(T.concA.repeat);
    const m = new THREE.MeshStandardMaterial({
      map: T.concA,
      normalMap: T.concN,
      roughnessMap: T.concO,
      aoMap: T.concO,
      metalness: 0,
      roughness: 1,
      normalScale: new V2(1.1, 1.1),
    });
    planarU = {
      tMacro: { value: T.gMac },
      tPlanar: { value: null },
      uPlanarMat: { value: new THREE.Matrix4() },
      uPlanarOn: { value: 0 },
      uG: { value: GS },
    };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, planarU);
      sh.vertexShader = sh.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec2 vGUv;varying vec4 vPl;uniform mat4 uPlanarMat;",
        )
        .replace(
          "#include <project_vertex>",
          "#include <project_vertex>\nvGUv=uv;vPl=uPlanarMat*modelMatrix*vec4(transformed,1.0);",
        );
      sh.fragmentShader = sh.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec2 vGUv;varying vec4 vPl;uniform sampler2D tMacro,tPlanar;uniform float uPlanarOn,uG;float gPud;float gWet;",
        )
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
     {vec4 mac=texture2D(tMacro,vGUv);float hm=sampledDiffuseColor.a;vec2 w=(vGUv-0.5)*uG;w.y=-w.y;
      vec2 jd=abs(fract(w/4.5+vec2(0.31,0.5))-0.5)*4.5;float jm=min(jd.x,jd.y);float aa=fwidth(jm);float joint=1.0-smoothstep(0.007,0.012+aa,jm);
      float lvl=mac.r+(hm-0.5)*0.17-joint*0.05;
      gPud=1.0-smoothstep(0.404,0.416,lvl);
      float damp=1.0-smoothstep(0.41,0.62,lvl);
      gWet=max(clamp(0.4+0.45*mac.g+0.65*damp,0.0,1.0),gPud);
      float ln=1.0-smoothstep(0.068,0.075,abs(w.y-5.9));ln=max(ln,(1.0-smoothstep(0.068,0.075,abs(w.x-6.8)))*step(w.y,5.9));
      ln*=smoothstep(0.36,0.47,hm*0.6+mac.b*0.5);
      vec3 dc=diffuseColor.rgb*(0.8+0.45*mac.b);
      dc=mix(dc,vec3(0.60,0.36,0.025)*(0.5+hm),ln*0.9);
      dc*=1.0-joint*0.65;dc*=mix(1.0,0.36,gWet);
      float dep=clamp((0.416-lvl)*16.0,0.0,1.0);dc=mix(dc,vec3(0.014,0.013,0.011),dep*0.8);
      diffuseColor=vec4(dc,1.0);}`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          "#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,roughnessFactor*0.36,gWet);roughnessFactor=mix(roughnessFactor,0.02,gPud);",
        )
        .replace(
          "#include <normal_fragment_maps>",
          "vec3 gFlatN=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(normal,gFlatN,gPud*0.985));",
        )
        .replace(
          "#include <lights_fragment_maps>",
          `#include <lights_fragment_maps>
     {vec2 puv=vPl.xy/vPl.w;vec2 nd=texture2D(normalMap,vNormalMapUv).xy*2.0-1.0;puv+=nd*mix(0.02,0.0015,gPud);
      vec3 pr=textureLod(tPlanar,puv,material.roughness*9.0).rgb;
      float kk=uPlanarOn*(1.0-smoothstep(0.1,0.6,material.roughness));radiance=mix(radiance,pr,kk);}`,
        );
    };
    ground = add(new THREE.PlaneGeometry(GS, GS), m);
    ground.rotation.x = -Math.PI / 2;
    ground.castShadow = false;
    // far apron so the horizon is not empty
    const far = add(
      new THREE.PlaneGeometry(900, 900),
      new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.5 }),
      0,
      -0.02,
      0,
      scene,
      false,
    );
    far.rotation.x = -Math.PI / 2;
  }
  function buildContainer() {
    const g = new THREE.Group(),
      L = 6.058,
      W = 2.438,
      H = 2.591,
      post = 0.13,
      rT = 0.09,
      rB = 0.16,
      PL = L - 2 * post,
      PH = H - rT - rB;
    const reg = (lx, ly) => {
      const sx = Math.min(1, lx / PL),
        sy = Math.min(1, ly / PH);
      return [sx, sy, R() * (1 - sx), R() * (1 - sy)];
    };
    const fm = (lx, ly, bias = 0.1) =>
      contMat({
        macro: T.mSide,
        mst: reg(lx, ly),
        ds: [lx / 0.8, ly / 0.8],
        bias,
      });
    const sideM = contMat({
      macro: T.mSide,
      mst: [1, 1, 0, 0],
      ds: [PL / 0.8, PH / 0.8],
      txt: 1,
    });
    const sg = corrGeo(PL, PH);
    add(sg, sideM, 0, rB + PH / 2, W / 2 - 0.042, g);
    const s2 = add(sg, sideM, 0, rB + PH / 2, -(W / 2 - 0.042), g);
    s2.rotation.y = Math.PI;
    const eW = W - 2 * post,
      e = add(
        corrGeo(eW, PH, {
          pitch: 0.25,
          fin: 0.06,
          slope: 0.06,
          fout: 0.07,
          depth: 0.04,
        }),
        fm(eW, PH, 0.04),
        -(L / 2 - 0.046),
        rB + PH / 2,
        0,
        g,
      );
    e.rotation.y = -Math.PI / 2;
    const rf = add(
      corrGeo(PL, W - 0.12, {
        pitch: 0.21,
        fin: 0.05,
        slope: 0.045,
        fout: 0.07,
        depth: 0.02,
      }),
      fm(PL, W, 0.1),
      0,
      H - 0.035,
      0,
      g,
    );
    rf.rotation.x = -Math.PI / 2;
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        add(
          new THREE.BoxGeometry(post, H - 0.2, post),
          fm(post, H, 0.12),
          sx * (L / 2 - post / 2),
          H / 2,
          sz * (W / 2 - post / 2),
          g,
        );
        for (const yy of [0.059, H - 0.059]) {
          const c = add(
            new THREE.BoxGeometry(0.178, 0.118, 0.162),
            fm(0.4, 0.4, 0.2),
            sx * (L / 2 - 0.085),
            yy,
            sz * (W / 2 - 0.077),
            g,
          );
          const h1 = add(
            new THREE.CircleGeometry(0.027, 16),
            M.black,
            0,
            0,
            sz * 0.0815,
            c,
            false,
          );
          h1.scale.set(1.5, 1, 1);
          if (sz < 0) h1.rotation.y = Math.PI;
          const h2 = add(
            new THREE.CircleGeometry(0.027, 16),
            M.black,
            sx * 0.0895,
            0,
            0,
            c,
            false,
          );
          h2.scale.set(1, 1.5, 1);
          h2.rotation.y = (sx * Math.PI) / 2;
        }
      }
    for (const sz of [-1, 1]) {
      add(
        new THREE.BoxGeometry(PL, rT, 0.06),
        fm(PL, rT * 4, 0.1),
        0,
        H - rT / 2,
        sz * (W / 2 - 0.03),
        g,
      );
      add(
        new THREE.BoxGeometry(PL, rB, 0.05),
        fm(PL, rB * 3, 0.2),
        0,
        rB / 2 + 0.012,
        sz * (W / 2 - 0.03),
        g,
      );
    }
    add(
      new THREE.BoxGeometry(0.06, rT, eW),
      fm(eW, rT * 4),
      -(L / 2 - 0.03),
      H - rT / 2,
      0,
      g,
    );
    add(
      new THREE.BoxGeometry(0.06, rB, eW),
      fm(eW, rB * 3, 0.2),
      -(L / 2 - 0.03),
      rB / 2 + 0.012,
      0,
      g,
    );
    // door end
    const hd = 0.12,
      sl = 0.16,
      DH = H - hd - sl - 0.012,
      DW = eW / 2 - 0.006,
      dx = L / 2 - 0.035;
    add(
      new THREE.BoxGeometry(0.1, hd, eW),
      fm(eW, hd * 4, 0.1),
      L / 2 - 0.05,
      H - hd / 2,
      0,
      g,
    );
    add(
      new THREE.BoxGeometry(0.1, sl, eW),
      fm(eW, sl * 3, 0.2),
      L / 2 - 0.05,
      sl / 2 + 0.012,
      0,
      g,
    );
    for (const s of [1, -1]) {
      const zc = s * (DW / 2 + 0.003),
        yc = sl + 0.006 + DH / 2;
      add(
        new THREE.BoxGeometry(0.05, DH, DW),
        contMat({
          macro: T.mDoor,
          mst: [0.5, 1, s > 0 ? 0 : 0.5, 0],
          ds: [DW / 0.8, DH / 0.8],
          txt: 1,
        }),
        dx,
        yc,
        zc,
        g,
      );
      for (const yy of [-1, 1])
        add(
          new THREE.BoxGeometry(0.014, 0.022, DW),
          M.rubberPlain,
          dx + 0.022,
          yc + yy * (DH / 2 - 0.011),
          zc,
          g,
        );
      for (const zz of [-1, 1])
        add(
          new THREE.BoxGeometry(0.014, DH, 0.022),
          M.rubberPlain,
          dx + 0.022,
          yc,
          zc + zz * (DW / 2 - 0.011),
          g,
        );
      for (const bz of [-0.23, 0.23]) {
        const z = zc + bz * DW * 1.0,
          bx = dx + 0.025 + 0.03;
        add(tcyl(0.017, 0.017, DH + 0.2, 0.5, 16), M.galv, bx, yc, z, g);
        for (const by of [-0.36, 0, 0.36])
          add(
            new THREE.BoxGeometry(0.05, 0.07, 0.075),
            fm(0.3, 0.3, 0.15),
            bx - 0.012,
            yc + by * DH,
            z,
            g,
          );
        for (const by of [-1, 1])
          add(
            tbox(0.06, 0.05, 0.1, 0.5),
            M.galv,
            bx - 0.005,
            yc + by * (DH / 2 + 0.075),
            z,
            g,
          );
        const hz = z - s * 0.2 * (bz * s > 0 ? -1 : 1) * -1;
        add(
          tbox(0.012, 0.04, 0.42, 0.5),
          M.galv,
          bx + 0.02,
          1.12 + (bz > 0 ? 0.0 : 0.09),
          z + (bz > 0 ? -1 : 1) * 0.2,
          g,
        );
        add(
          new THREE.BoxGeometry(0.03, 0.07, 0.05),
          fm(0.3, 0.3, 0.2),
          bx,
          1.12 + (bz > 0 ? 0.0 : 0.09),
          z + (bz > 0 ? -1 : 1) * 0.38,
          g,
        );
      }
      for (const hy of [-0.4, -0.14, 0.14, 0.4]) {
        add(
          tcyl(0.013, 0.013, 0.13, 0.5, 10),
          M.galv,
          dx + 0.03,
          yc + hy * DH,
          s * (DW + 0.012),
          g,
        );
        add(
          new THREE.BoxGeometry(0.012, 0.09, 0.13),
          fm(0.3, 0.3, 0.2),
          dx + 0.026,
          yc + hy * DH,
          s * (DW - 0.05),
          g,
        );
      }
    }
    const csc = add(
      new THREE.BoxGeometry(0.003, 0.11, 0.22),
      [M.plate, M.brass, M.brass, M.brass, M.brass, M.brass],
      dx + 0.027,
      0.62,
      DW / 2 + 0.02,
      g,
    );
    add(
      new THREE.BoxGeometry(L - 0.3, H - 0.25, W - 0.3),
      M.black,
      0,
      H / 2,
      0,
      g,
    );
    g.position.set(0, 0.004, -1.215);
    scene.add(g);
  }
  function buildLamp() {
    const g = new THREE.Group();
    g.position.set(-3.2, 0, 6.6);
    add(tcyl(0.065, 0.095, 6.4, 0.5), M.galv, 0, 3.2, 0, g);
    add(tbox(0.34, 0.02, 0.34, 0.5), M.galv, 0, 0.01, 0, g);
    for (const a of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      add(
        new THREE.CylinderGeometry(0.014, 0.014, 0.05, 8),
        M.steelDark,
        a[0] * 0.13,
        0.04,
        a[1] * 0.13,
        g,
      );
    add(tbox(0.3, 0.36, 0.012, 0.5), M.galv, 0, 0.85, 0.098, g);
    const curve = new THREE.CatmullRomCurve3([
      new V3(0, 6.3, 0),
      new V3(0, 6.62, -0.25),
      new V3(0, 6.72, -0.9),
      new V3(0, 6.66, -1.55),
    ]);
    add(
      uvS(new THREE.TubeGeometry(curve, 24, 0.04, 12), 3.4, 0.5),
      M.galv,
      0,
      0,
      0,
      g,
    );
    const hd = add(
      new THREE.BoxGeometry(0.3, 0.11, 0.72),
      M.housing,
      0,
      6.6,
      -1.9,
      g,
    );
    hd.rotation.x = -0.06;
    const lens = add(
      new THREE.BoxGeometry(0.2, 0.02, 0.46),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(34, 15, 3.6),
        fog: false,
      }),
      0,
      6.535,
      -1.92,
      g,
      false,
    );
    scene.add(g);
    const sp = new THREE.SpotLight(
      new THREE.Color().setRGB(1, 0.55, 0.23),
      620,
      40,
      1.05,
      0.75,
      2,
    );
    sp.position.copy(lampPos);
    sp.target.position.set(-0.8, 0, 0.9);
    sp.castShadow = true;
    sp.shadow.mapSize.set(SOFT ? 1024 : 2048, SOFT ? 1024 : 2048);
    sp.shadow.camera.near = 1;
    sp.shadow.camera.far = 30;
    sp.shadow.bias = -0.0006;
    sp.shadow.normalBias = 0.025;
    sp.shadow.radius = 3;
    scene.add(sp, sp.target);
    // cold LED flood, behind-right
    const cp = new V3(15, 10, -4.5);
    const cs = new THREE.SpotLight(
      new THREE.Color().setRGB(0.6, 0.8, 1),
      1350,
      60,
      0.7,
      0.8,
      2,
    );
    cs.position.copy(cp);
    cs.target.position.set(0.5, 0, 1.5);
    cs.castShadow = true;
    cs.shadow.mapSize.set(SOFT ? 1024 : 2048, SOFT ? 1024 : 2048);
    cs.shadow.camera.near = 4;
    cs.shadow.camera.far = 45;
    cs.shadow.bias = -0.0006;
    cs.shadow.normalBias = 0.03;
    cs.shadow.radius = 2.5;
    scene.add(cs, cs.target);
    add(
      new THREE.CylinderGeometry(0.08, 0.12, 10, 10),
      M.housing,
      cp.x + 0.4,
      5,
      cp.z - 0.2,
      scene,
      false,
    );
    add(
      new THREE.BoxGeometry(0.5, 0.35, 0.12),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(9, 12, 16),
        fog: false,
      }),
      cp.x,
      cp.y,
      cp.z,
      scene,
      false,
    ).lookAt(0.5, 0, 1.5);
    // far warm wash for the stacks
    const w = new THREE.SpotLight(
      new THREE.Color().setRGB(1, 0.52, 0.2),
      1500,
      90,
      1.1,
      1,
      2,
    );
    w.position.set(4, 17, -24);
    w.target.position.set(0, 0, -30);
    scene.add(w, w.target);
    scene.add(
      new THREE.HemisphereLight(
        new THREE.Color().setRGB(0.16, 0.3, 0.62),
        new THREE.Color().setRGB(0.07, 0.06, 0.05),
        0.85,
      ),
    );
  }
  function buildCabinet() {
    const g = new THREE.Group();
    g.position.set(-4.15, 0, 1.25);
    g.rotation.y = 0.42;
    for (const sx of [-1, 1])
      add(tbox(0.05, 0.36, 0.22, 0.5), M.galv, sx * 0.24, 0.18, 0, g);
    add(tbox(0.5, 0.012, 0.3, 0.5), M.galv, 0, 0.006, 0, g);
    add(tbox(0.62, 0.84, 0.28, 0.5), M.galv, 0, 0.78, 0, g);
    add(new THREE.BoxGeometry(0.556, 0.776, 0.01), M.black, 0, 0.78, 0.1385, g);
    add(tbox(0.54, 0.76, 0.016, 0.5), M.galv, 0, 0.78, 0.147, g);
    const rf = add(tbox(0.7, 0.018, 0.38, 0.5), M.galv, 0, 1.225, 0.03, g);
    rf.rotation.x = 0.09;
    for (const hy of [0.52, 1.04]) {
      const h = add(
        tcyl(0.012, 0.012, 0.09, 0.5, 10),
        M.galv,
        -0.275,
        hy,
        0.15,
        g,
      );
    }
    add(
      new THREE.CylinderGeometry(0.022, 0.022, 0.02, 16).rotateX(Math.PI / 2),
      M.steelDark,
      0.215,
      0.78,
      0.162,
      g,
    );
    add(
      new THREE.BoxGeometry(0.03, 0.13, 0.018),
      M.rubberPlain,
      0.215,
      0.74,
      0.178,
      g,
    );
    add(tcyl(0.021, 0.021, 0.37, 0.5, 12), M.galv, 0.12, 0.185, -0.06, g);
    add(tcyl(0.016, 0.016, 0.37, 0.5, 12), M.galv, -0.1, 0.185, -0.06, g);
    // nameplate
    const pl = add(
      new THREE.BoxGeometry(0.2, 0.1, 0.0024),
      [M.brass, M.brass, M.brass, M.brass, M.plate, M.brass],
      0,
      0.98,
      0.1562,
      g,
    );
    for (const a of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const rv = add(
        new THREE.SphereGeometry(0.0034, 12, 8),
        M.galv,
        a[0] * 0.0924,
        0.98 + a[1] * 0.0424,
        0.1568,
        g,
      );
      rv.scale.z = 0.55;
    }
    // guard hoop
    const c = new THREE.CatmullRomCurve3(
      [
        new V3(-0.55, 0, 0.62),
        new V3(-0.55, 0.72, 0.62),
        new V3(-0.5, 0.82, 0.62),
        new V3(-0.4, 0.86, 0.62),
        new V3(0.4, 0.86, 0.62),
        new V3(0.5, 0.82, 0.62),
        new V3(0.55, 0.72, 0.62),
        new V3(0.55, 0, 0.62),
      ],
      false,
      "catmullrom",
      0.1,
    );
    add(
      uvS(new THREE.TubeGeometry(c, 80, 0.03, 14), 5, 0.4),
      M.galv,
      0,
      0,
      0,
      g,
    );
    for (const sx of [-1, 1])
      add(
        tcyl(0.075, 0.075, 0.012, 0.5, 20),
        M.galv,
        sx * 0.55,
        0.006,
        0.62,
        g,
      );
    const mat = add(
      tbox(1.0, 0.014, 0.62, 0.42),
      M.rubber,
      0.05,
      0.007,
      1.15,
      g,
    );
    mat.rotation.y = 0.06;
    scene.add(g);
    g.updateMatrixWorld(true);
    plateWorld = pl.getWorldPosition(new V3());
  }
  function buildTires() {
    const pr = [
      [0.285, -0.098],
      [0.298, -0.124],
      [0.35, -0.142],
      [0.42, -0.148],
      [0.48, -0.14],
      [0.508, -0.122],
      [0.52, -0.098],
      [0.5225, -0.05],
      [0.5225, 0.05],
      [0.52, 0.098],
      [0.508, 0.122],
      [0.48, 0.14],
      [0.42, 0.148],
      [0.35, 0.142],
      [0.298, 0.124],
      [0.285, 0.098],
    ];
    const cv = new THREE.CatmullRomCurve3(
      pr.map((p) => new V3(p[0], p[1], 0)),
      false,
      "catmullrom",
      0.5,
    )
      .getSpacedPoints(110)
      .map((p) => new V2(p.x, p.y));
    const geo = new THREE.LatheGeometry(cv, 96);
    const t1 = add(geo, M.tire, -1.95, 0.15, 2.45);
    t1.rotation.y = 0.4;
    const t2 = add(geo, M.tire, -1.9, 0.447, 2.4);
    t2.rotation.y = 2.1;
    t2.rotation.z = 0.012;
    const t3 = add(geo, M.tire, -0.75, 0.512, 0.27);
    t3.rotation.set(Math.PI / 2 - 0.2, 0, 0.7, "XZY");
    for (const t of [t1, t2, t3]) add(geo, M.tireIn, 0, 0, 0, t);
    // wheel chock
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    sh.lineTo(0.3, 0);
    sh.lineTo(0.3, 0.03);
    sh.quadraticCurveTo(0.1, 0.06, 0.03, 0.19);
    sh.lineTo(0, 0.19);
    sh.lineTo(0, 0);
    const ck = add(
      uvS(
        new THREE.ExtrudeGeometry(sh, {
          depth: 0.2,
          bevelEnabled: true,
          bevelSize: 0.006,
          bevelThickness: 0.006,
          bevelSegments: 2,
        }),
        2.4,
        2.4,
      ),
      M.rubber,
      -0.3,
      0,
      0.52,
    );
    ck.rotation.y = Math.PI;
  }
  function woodBox(w, h, d, axis, x, y, z, parent) {
    const geo = new THREE.BoxGeometry(w, h, d),
      p = geo.attributes.position,
      n = geo.attributes.normal,
      uv = geo.attributes.uv,
      col = new Float32Array(p.count * 3);
    const ou = R(),
      ov = R(),
      tn = 0.72 + R() * 0.42,
      wm = 0.95 + R() * 0.1;
    for (let i = 0; i < p.count; i++) {
      const P = [p.getX(i), p.getY(i), p.getZ(i)],
        Nv = [n.getX(i), n.getY(i), n.getZ(i)];
      const end = Math.abs(Nv[axis]) > 0.5;
      if (end) {
        const o = [0, 1, 2].filter((a) => a !== axis);
        uv.setXY(i, P[o[0]] / 0.22 + ou, P[o[1]] / 0.22 + ov);
      } else {
        const o = [0, 1, 2].filter(
          (a) => a !== axis && Math.abs(Nv[a]) < 0.5,
        )[0];
        uv.setXY(
          i,
          P[axis] / 1.0 + ou,
          P[o] / 0.4 + ov + (Math.abs(Nv[1]) > 0.5 ? 0 : 0.37),
        );
      }
      col[i * 3] = tn * wm;
      col[i * 3 + 1] = tn;
      col[i * 3 + 2] = tn * (2 - wm);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const mats = [0, 1, 2, 3, 4, 5].map((f) =>
      f >> 1 === axis ? M.woodEnd : M.wood,
    );
    const m = add(geo, mats, x, y, z, parent);
    m.rotation.set(
      (R() - 0.5) * 0.012,
      (R() - 0.5) * 0.02,
      (R() - 0.5) * 0.012,
    );
    return m;
  }
  function buildPallet() {
    const g = new THREE.Group(),
      bw = [0.145, 0.1, 0.145, 0.1, 0.145],
      gap = (0.8 - 0.635) / 4;
    let z = -0.4;
    const nails = [];
    bw.forEach((w) => {
      woodBox(
        1.2 - R() * 0.006,
        0.022,
        w,
        0,
        (R() - 0.5) * 0.006,
        0.133,
        z + w / 2,
        g,
      );
      for (const x of [-0.5275, 0, 0.5275])
        for (const s of [-1, 1])
          nails.push([
            x + s * 0.04 + (R() - 0.5) * 0.02,
            0.1445,
            z + w / 2 + s * w * 0.22,
          ]);
      z += w + gap;
    });
    for (const x of [-0.5275, 0, 0.5275]) {
      woodBox(0.145, 0.022, 0.8, 2, x, 0.111, 0, g);
      for (const zz of [-0.35, 0, 0.35])
        woodBox(0.145, 0.078, zz === 0 ? 0.145 : 0.1, 0, x, 0.061, zz, g);
    }
    [
      [-0.35, 0.1],
      [0, 0.145],
      [0.35, 0.1],
    ].forEach((b) => woodBox(1.2, 0.022, b[1], 0, 0, 0.011, b[0], g));
    const im = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.0042, 0.0042, 0.0016, 10),
        M.steelDark,
        nails.length,
      ),
      mm = new THREE.Matrix4();
    nails.forEach((n, i) => {
      mm.makeTranslation(n[0], n[1], n[2]);
      im.setMatrixAt(i, mm);
    });
    g.add(im);
    return g;
  }
  function buildPallets() {
    const a = buildPallet();
    a.position.set(2.55, 0, 2.35);
    a.rotation.y = 0.28;
    scene.add(a);
    const b = buildPallet();
    b.position.set(2.6, 0.146, 2.3);
    b.rotation.y = 0.42;
    scene.add(b);
    const c = buildPallet();
    c.rotation.set(-(Math.PI / 2 - 0.17), 0, 0);
    c.position.set(1.35, 0.4, 0.2);
    const cg = new THREE.Group();
    cg.add(c);
    cg.rotation.y = -0.04;
    scene.add(cg);
  }
  function buildBackdrop() {
    // corrugated stripes normal for far stacks
    const S = 64,
      hh = new Float32Array(S * S);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const p = x / S;
        hh[y * S + x] = ss(0.1, 0.3, p) * ss(0.9, 0.7, p);
      }
    const nm = nrm(hh, S, S, 2.5);
    nm.repeat.set(22, 1);
    const mat = new THREE.MeshStandardMaterial({
      normalMap: nm,
      roughness: 0.5,
      metalness: 0,
    });
    const cols = [
      0x7a2a1c, 0x1c5a70, 0x8a5a12, 0x4a4d50, 0x23406a, 0x6a1f1a, 0x2f5a3a,
      0x8a8478,
    ];
    const slots = [];
    const row = (x0, z0, dx, dz, n, rot) => {
      for (let i = 0; i < n; i++) {
        const hN = 1 + ((R() * 3.6) | 0);
        if (R() < 0.12) continue;
        for (let k = 0; k < hN; k++)
          slots.push([
            x0 + dx * i,
            1.3 + k * 2.6,
            z0 + dz * i,
            rot + (R() - 0.5) * 0.01,
          ]);
      }
    };
    row(-34, -19, 6.25, 0, 12, 0);
    row(-34, -22, 6.25, 0, 12, 0);
    row(-34, -29, 6.25, 0, 12, 0);
    row(-31, 20, 6.25, 0, 11, 0);
    row(-31, 23, 6.25, 0, 11, 0);
    row(-21, -12, 0, 6.25, 4, Math.PI / 2);
    row(-24.5, -12, 0, 6.25, 5, Math.PI / 2);
    row(23, -14, 0, 6.25, 5, Math.PI / 2);
    row(26.5, -14, 0, 6.25, 5, Math.PI / 2);
    const im = new THREE.InstancedMesh(
        new THREE.BoxGeometry(6.06, 2.59, 2.44),
        mat,
        slots.length,
      ),
      d = new THREE.Object3D(),
      c = new THREE.Color();
    slots.forEach((s, i) => {
      d.position.set(s[0], s[1], s[2]);
      d.rotation.y = s[3];
      d.updateMatrix();
      im.setMatrixAt(i, d.matrix);
      c.set(cols[(R() * cols.length) | 0]).multiplyScalar(0.5);
      im.setColorAt(i, c);
    });
    im.castShadow = false;
    im.receiveShadow = false;
    scene.add(im);
    // distant yard lights
    const warm = new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(22, 10, 2.6),
      }),
      cool = new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(9, 12, 16),
      }),
      red = new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(14, 0.6, 0.3),
      });
    const sg = new THREE.SphereGeometry(0.22, 10, 8),
      dk = new THREE.MeshBasicMaterial({ color: 0x0a0d12 });
    [
      [-30, 16, -34, 0],
      [-8, 17, -36, 0],
      [14, 16, -35, 0],
      [34, 17, -30, 1],
      [-40, 15, -4, 0],
      [40, 16, 6, 1],
      [-28, 16, 30, 0],
      [6, 17, 34, 1],
      [30, 15, 28, 0],
      [4, 17, -24.3, 0],
    ].forEach((p) => {
      add(sg, p[3] ? cool : warm, p[0], p[1], p[2], scene, false);
      add(
        new THREE.CylinderGeometry(0.12, 0.2, p[1], 6),
        dk,
        p[0],
        p[1] / 2,
        p[2] - 0.4,
        scene,
        false,
      );
    });
    // gantry crane silhouettes
    for (const cx of [-38, 26]) {
      const cg = new THREE.Group();
      cg.position.set(cx, 0, -95);
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          add(
            new THREE.BoxGeometry(1.6, 52, 1.6),
            dk,
            sx * 11,
            26,
            sz * 9,
            cg,
            false,
          );
      add(new THREE.BoxGeometry(26, 2.4, 3), dk, 0, 36, 0, cg, false);
      add(new THREE.BoxGeometry(3.2, 3.4, 80), dk, 0, 53, 18, cg, false);
      add(new THREE.BoxGeometry(1.2, 22, 1.2), dk, 0, 64, 0, cg, false);
      const t1 = add(
        new THREE.BoxGeometry(0.8, 0.8, 62),
        dk,
        0,
        64,
        27,
        cg,
        false,
      );
      t1.rotation.x = 0.33;
      add(sg, red, 0, 75.5, 0, cg, false).scale.setScalar(2.2);
      add(sg, red, 0, 55, 57, cg, false).scale.setScalar(2.2);
      add(sg, cool, -3, 50, 30, cg, false).scale.setScalar(2);
      add(sg, warm, 3, 50, 6, cg, false).scale.setScalar(2);
      scene.add(cg);
    }
  }
  /* ---------------------------------------------------------- post */
  const VS =
    "varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}";
  const fsq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  fsq.frustumCulled = false;
  const fsS = new THREE.Scene();
  fsS.add(fsq);
  const fsC = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const sm_ = (fs, u, x = {}) =>
    new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: fs,
      uniforms: u,
      depthTest: false,
      depthWrite: false,
      ...x,
    });
  const mDown = sm_(
    `varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float thr;void main(){vec3 c=texture2D(t,vUv+px*vec2(-1,-1)).rgb+texture2D(t,vUv+px*vec2(1,-1)).rgb+texture2D(t,vUv+px*vec2(-1,1)).rgb+texture2D(t,vUv+px*vec2(1,1)).rgb;c*=.25;
  if(thr>0.){c=min(c,vec3(48.));float l=max(c.r,max(c.g,c.b));c*=smoothstep(thr,thr+1.6,l);}gl_FragColor=vec4(c,1.);}`,
    { t: { value: null }, px: { value: new V2() }, thr: { value: 0 } },
  );
  const mUp = sm_(
    `varying vec2 vUv;uniform sampler2D t;uniform vec2 px;void main(){vec3 c=texture2D(t,vUv).rgb*4.;c+=(texture2D(t,vUv+px*vec2(-1,0)).rgb+texture2D(t,vUv+px*vec2(1,0)).rgb+texture2D(t,vUv+px*vec2(0,-1)).rgb+texture2D(t,vUv+px*vec2(0,1)).rgb)*2.;
  c+=texture2D(t,vUv+px*vec2(-1,-1)).rgb+texture2D(t,vUv+px*vec2(1,-1)).rgb+texture2D(t,vUv+px*vec2(-1,1)).rgb+texture2D(t,vUv+px*vec2(1,1)).rgb;gl_FragColor=vec4(c/16.,1.);}`,
    { t: { value: null }, px: { value: new V2() } },
    { blending: THREE.AdditiveBlending, transparent: true },
  );
  const mFinal = sm_(
    `varying vec2 vUv;uniform sampler2D t,b;uniform float exposure,bloom,time;
  vec3 fit(vec3 v){vec3 a=v*(v+0.0245786)-0.000090537;vec3 b=v*(0.983729*v+0.4329510)+0.238081;return a/b;}
  const mat3 AI=mat3(vec3(0.59719,0.07600,0.02840),vec3(0.35458,0.90834,0.13383),vec3(0.04823,0.01566,0.83777));
  const mat3 AO=mat3(vec3(1.60475,-0.10208,-0.00327),vec3(-0.53108,1.10813,-0.07276),vec3(-0.07367,-0.00605,1.07602));
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+time)*43758.5453);}
  void main(){vec3 c=texture2D(t,vUv).rgb+texture2D(b,vUv).rgb*bloom;vec2 q=vUv-.5;c*=1.-dot(q,q)*.75;
    c*=exposure/0.6;c=AO*fit(AI*c);c=clamp(c,0.,1.);
    c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
    c+=(h(gl_FragCoord.xy)-.5)*.022*(1.-.5*dot(c,vec3(.33)));gl_FragColor=vec4(c,1.);}`,
    {
      t: { value: null },
      b: { value: null },
      exposure: { value: 0.82 },
      bloom: { value: 0.11 },
      time: { value: 0 },
    },
  );
  let rtS,
    rtR,
    mips = [];
  const vcam = new THREE.PerspectiveCamera();
  function resize() {
    const w = Math.max(2, Math.floor(host.clientWidth * DPR)),
      h = Math.max(2, Math.floor(host.clientHeight * DPR));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    rtS && rtS.dispose();
    rtR && rtR.dispose();
    mips.forEach((m) => m.dispose());
    rtS = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: SOFT ? 0 : 4,
    });
    rtR = new THREE.WebGLRenderTarget(w >> 1, h >> 1, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    mips = [];
    let mw = w >> 1,
      mh = h >> 1;
    for (let i = 0; i < 6 && mw > 4 && mh > 4; i++) {
      mips.push(
        new THREE.WebGLRenderTarget(mw, mh, {
          type: THREE.HalfFloatType,
          depthBuffer: false,
        }),
      );
      mw >>= 1;
      mh >>= 1;
    }
  }
  function pass(mat, target) {
    fsq.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(fsS, fsC);
  }
  const BIAS = new THREE.Matrix4().set(
    0.5,
    0,
    0,
    0.5,
    0,
    0.5,
    0,
    0.5,
    0,
    0,
    0.5,
    0.5,
    0,
    0,
    0,
    1,
  );
  const tv = new V3();
  function renderFrame(time) {
    // planar reflection (y=0)
    vcam.projectionMatrix.copy(camera.projectionMatrix);
    vcam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    vcam.position.set(camera.position.x, -camera.position.y, camera.position.z);
    vcam.up.set(0, -1, 0);
    camera.getWorldDirection(tv);
    vcam.lookAt(
      vcam.position.x + tv.x,
      vcam.position.y - tv.y,
      vcam.position.z + tv.z,
    );
    vcam.updateMatrixWorld(true);
    planarU.uPlanarMat.value
      .copy(BIAS)
      .multiply(vcam.projectionMatrix)
      .multiply(vcam.matrixWorldInverse);
    ground.visible = false;
    renderer.setRenderTarget(rtR);
    renderer.render(scene, vcam);
    ground.visible = true;
    planarU.tPlanar.value = rtR.texture;
    planarU.uPlanarOn.value = 1;
    renderer.setRenderTarget(rtS);
    renderer.render(scene, camera);
    // bloom
    let src = rtS;
    mDown.uniforms.thr.value = 1.15;
    for (let i = 0; i < mips.length; i++) {
      mDown.uniforms.t.value = src.texture;
      mDown.uniforms.px.value.set(0.5 / src.width, 0.5 / src.height);
      pass(mDown, mips[i]);
      mDown.uniforms.thr.value = 0;
      src = mips[i];
    }
    renderer.autoClear = false;
    for (let i = mips.length - 1; i > 0; i--) {
      mUp.uniforms.t.value = mips[i].texture;
      mUp.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height);
      pass(mUp, mips[i - 1]);
    }
    renderer.autoClear = true;
    mFinal.uniforms.t.value = rtS.texture;
    mFinal.uniforms.b.value = mips[0].texture;
    mFinal.uniforms.time.value = time % 10;
    pass(mFinal, null);
  }
  function bakeEnv() {
    const crt = new THREE.WebGLCubeRenderTarget(256, {
        type: THREE.HalfFloatType,
      }),
      cc = new THREE.CubeCamera(0.1, 600, crt),
      pm = new THREE.PMREMGenerator(renderer);
    cc.position.set(-0.6, 1.25, 2.9);
    planarU.uPlanarOn.value = 0;
    let prev = null;
    for (let i = 0; i < 2; i++) {
      cc.update(renderer, scene);
      const e = pm.fromCubemap(crt.texture);
      scene.environment = e.texture;
      prev && prev.dispose();
      prev = e;
    }
    scene.environmentIntensity = 1.0;
    crt.dispose();
    pm.dispose();
  }
  /* ---------------------------------------------------------- views & controls */
  const VIEWS = [
    {
      n: "全景",
      d: "钠灯暖光 + 冷色天光与 LED 泛光。环境反射由场景自身烘焙，积水使用实时平面反射。",
      t: [-0.3, 1.15, 0.9],
      th: 0.52,
      ph: 1.37,
      r: 11.8,
      osc: 0.85,
    },
    {
      n: "湿混凝土",
      d: "扫面纹理、骨料、裂缝与伸缩缝；高度场决定哪里积水，水洼压平法线并把粗糙度降到接近镜面。",
      t: [0.7, 0.0, 3.5],
      th: 0.34,
      ph: 1.4,
      r: 4.0,
      osc: 0.5,
    },
    {
      n: "集装箱钢板",
      d: "真实梯形瓦楞几何；锈蚀由宏观遮罩与细节噪声阈值混合，流锈自上而下，箱号按 ISO 6346 计算校验位。",
      t: [-0.3, 1.3, 0.0],
      th: 0.2,
      ph: 1.5,
      r: 4.6,
      osc: 0.5,
    },
    {
      n: "镀锌钢",
      d: "Voronoi 锌花：每颗晶粒有独立的亮度、粗糙度与羽状条纹方向，局部白锈为非金属。",
      t: [-4.0, 0.8, 1.5],
      th: 1.0,
      ph: 1.38,
      r: 1.75,
      osc: 0.45,
    },
    {
      n: "黑色橡胶",
      d: "低反照率（≈0.03）橡胶，模压胎纹与胎侧凸字，沟槽里积着浮灰。",
      t: [-1.75, 0.36, 2.2],
      th: 0.25,
      ph: 1.12,
      r: 1.9,
      osc: 0.5,
    },
    {
      n: "木托盘",
      d: "逐块板条独立 UV 与色差，早晚材年轮、节疤、干裂与端面年轮，钉头为独立几何。",
      t: [2.5, 0.2, 2.3],
      th: 0.55,
      ph: 1.08,
      r: 2.1,
      osc: 0.5,
    },
    {
      n: "金属铭牌",
      d: "黄铜蚀刻牌：凸字、手工钢印、掉漆、划痕、氧化发暗与铜绿。",
      t: [0, 0, 0],
      th: 0.42 + 0.3,
      ph: 1.5,
      r: 0.36,
      osc: 0.3,
    },
  ];
  const st = { t: new V3(), th: 0, ph: 1, r: 10 },
    goal = { t: new V3(), th: 0, ph: 1, r: 10 };
  let cur = 0,
    auto = !Q.has("still"),
    oscT = 0,
    idle = 9,
    osc = 0;
  const movementKeys = new Map([
    ["w", "forward"],
    ["arrowup", "forward"],
    ["s", "back"],
    ["arrowdown", "back"],
    ["a", "left"],
    ["arrowleft", "left"],
    ["d", "right"],
    ["arrowright", "right"],
  ]);
  const pressedKeys = new Set();
  const walkDirection = new V3();
  function setView(i, snap) {
    cur = i;
    const v = VIEWS[i];
    goal.t.fromArray(v.t);
    goal.th = v.th;
    goal.ph = v.ph;
    goal.r = v.r;
    oscT = 0;
    idle = 9;
    if (snap) {
      st.t.copy(goal.t);
      st.th = goal.th;
      st.ph = goal.ph;
      st.r = goal.r;
    }
    bar.querySelectorAll("button").forEach((button, index) => {
      button.classList.toggle("on", index === i);
      button.setAttribute("aria-pressed", String(index === i));
    });
    cname.textContent = v.n;
    cdesc.textContent = v.d;
  }
  function buildUI() {
    VIEWS.forEach((v, i) => {
      const b = document.createElement("button");
      b.innerHTML = "<i>" + i + "</i>" + v.n;
      b.onclick = () => setView(i);
      bar.appendChild(b);
    });
    const el = renderer.domElement,
      pts = new Map();
    let pd = 0;
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    el.addEventListener("pointerdown", (e) => {
      el.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button });
      pd = 0;
    });
    el.addEventListener("pointerup", (e) => pts.delete(e.pointerId));
    el.addEventListener("pointercancel", (e) => pts.delete(e.pointerId));
    el.addEventListener("pointermove", (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x,
        dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      idle = 0;
      if (pts.size === 2) {
        const a = [...pts.values()],
          d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
        if (pd) goal.r *= pd / d;
        pd = d;
        return;
      }
      if (p.b === 2 || e.shiftKey) {
        const k = goal.r * 0.0016;
        const rx = new V3(Math.cos(st.th), 0, -Math.sin(st.th));
        goal.t.addScaledVector(rx, -dx * k);
        goal.t.y = Math.max(0, goal.t.y + dy * k);
      } else {
        goal.th -= dx * 0.005;
        goal.ph = cl(goal.ph - dy * 0.005, 0.15, 1.56);
      }
    });
    el.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        goal.r = cl(goal.r * Math.exp(e.deltaY * 0.0012), 0.18, 30);
        idle = 0;
      },
      { passive: false },
    );
    addEventListener(
      "keydown",
      (e) => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const key = e.key.toLowerCase();
        if (/^[0-6]$/.test(key)) setView(Number(key));
        if (
          key === " " &&
          !e.repeat &&
          !(e.target instanceof HTMLButtonElement)
        ) {
          auto = !auto;
          e.preventDefault();
        }
        if (movementKeys.has(key)) {
          pressedKeys.add(key);
          e.preventDefault();
        }
      },
      { signal },
    );
    addEventListener("keyup", (e) => pressedKeys.delete(e.key.toLowerCase()), {
      signal,
    });
    addEventListener("blur", () => pressedKeys.clear(), { signal });
    addEventListener("resize", resize, { signal });
  }
  function updateCam(dt) {
    if (pressedKeys.size) {
      const moving = new Set(
        [...pressedKeys].map((key) => movementKeys.get(key)),
      );
      const forward =
        Number(moving.has("forward")) - Number(moving.has("back"));
      const sideways = Number(moving.has("right")) - Number(moving.has("left"));
      const heading = st.th + osc;
      walkDirection
        .set(
          sideways * Math.cos(heading) - forward * Math.sin(heading),
          0,
          -sideways * Math.sin(heading) - forward * Math.cos(heading),
        )
        .normalize();
      goal.t.addScaledVector(
        walkDirection,
        Math.min(dt, 0.05) * cl(goal.r * 0.55, 0.35, 2.6),
      );
      goal.t.x = cl(goal.t.x, -18, 18);
      goal.t.z = cl(goal.t.z, -18, 18);
      idle = 0;
    }
    idle += dt;
    if (auto && idle > 2.5) oscT += dt;
    const v = VIEWS[cur];
    const tgt = Q.has("osc")
      ? +Q.get("osc")
      : auto
        ? Math.sin(oscT * 0.11) * v.osc
        : osc;
    osc += (tgt - osc) * (Q.has("osc") ? 1 : Math.min(1, dt * 1.5));
    const k = 1 - Math.exp(-dt * 3.2);
    st.t.lerp(goal.t, k);
    st.th += (goal.th - st.th) * k;
    st.ph += (goal.ph - st.ph) * k;
    st.r += (goal.r - st.r) * k;
    const th = st.th + osc,
      sp = Math.sin(st.ph);
    camera.position.set(
      st.t.x + st.r * sp * Math.sin(th),
      Math.max(0.06, st.t.y + st.r * Math.cos(st.ph)),
      st.t.z + st.r * sp * Math.cos(th),
    );
    camera.lookAt(st.t);
    camera.updateMatrixWorld();
  }
  /* ---------------------------------------------------------- boot */
  const tick = () => new Promise((r) => setTimeout(r, 16));
  async function boot() {
    const steps = [
      ["噪声场", genNoise],
      ["湿混凝土", genConcrete],
      ["积水高度场", genGroundMacro],
      ["锈蚀细节", genContainerDetail],
      ["箱体喷涂与流锈", genContainerMacros],
      ["镀锌锌花", genGalv],
      [
        "橡胶",
        () => {
          genRubber();
          genTire();
        },
      ],
      ["木纹", genWood],
      ["铭牌", genPlate],
      [
        "搭建场景",
        () => {
          buildMaterials();
          buildSky();
          buildGround();
          buildContainer();
          buildLamp();
          buildCabinet();
          buildTires();
          buildPallets();
          buildBackdrop();
        },
      ],
    ];
    for (let i = 0; i < steps.length; i++) {
      ltxt.textContent = "正在生成 · " + steps[i][0];
      lbar.style.width = (i / steps.length) * 100 + "%";
      await tick();
      signal.throwIfAborted();
      steps[i][1]();
    }
    ltxt.textContent = "烘焙环境反射";
    lbar.style.width = "96%";
    await tick();
    signal.throwIfAborted();
    VIEWS[6].t = plateWorld.toArray();
    resize();
    buildUI();
    renderer.shadowMap.needsUpdate = true;
    bakeEnv();
    setView(cl(parseInt(Q.get("view") || "0") || 0, 0, 6), true);
    let last = performance.now(),
      frames = 0;
    renderer.setAnimationLoop((now) => {
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      updateCam(dt);
      renderFrame(now / 1000);
      if (++frames === 3) {
        loading.style.opacity = 0;
        loading.style.pointerEvents = "none";
        setTimeout(() => loading.remove(), 900);
      }
    });
  }
  signal.addEventListener(
    "abort",
    () => {
      renderer.setAnimationLoop(null);
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
    { once: true },
  );
  return boot();
}
