(function () {
  "use strict";
  let prepared = false;
  window.createArchiveRenderer = function (canvas, images, variant, size) {
    const g = canvas.getContext("2d"),
      pi = Math.PI;
    const kind = ["A", "B", "C"].includes(variant) ? variant : "C";
    let W,
      H,
      D,
      X,
      Y,
      U,
      sw,
      sh,
      edge,
      composite,
      background,
      t = 0;
    const clamp = (x) => Math.max(0, Math.min(1, x));
    const sm = (x) => x * x * (3 - 2 * x);
    const v = (a, b) => clamp((t - a) / (b - a));
    const go = (a, b) => sm(v(a, b));
    let seed = 7339;
    function rand() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const sparks = Array.from({ length: 114 }, (_, i) => ({
      angle: rand() * pi * 2,
      speed: 0.12 + rand() * 0.37,
      drag: 1.8 + rand() * 3,
      life: 0.28 + rand() * 0.62,
      width: 0.5 + rand() * 1.5,
      curl: (rand() - 0.5) * 2,
      delay: i < 26 ? 0 : rand() * 0.065,
    }));
    let settled = false;
    // `still` allows a sharper bitmap once nothing moves any more.
    function resize(still) {
      settled = false;
      const box = size || canvas.getBoundingClientRect();
      W = box.width;
      H = box.height;
      D = Math.min(
        window.devicePixelRatio || 1,
        still ? 2 : 1.75,
        (still ? 3840 : 2000) / Math.max(W, H, 1),
      );
      canvas.width = Math.max(1, Math.round(W * D));
      canvas.height = Math.max(1, Math.round(H * D));
      g.setTransform(D, 0, 0, D, 0, 0);
      X = W / 2;
      Y = H / 2;
      U = Math.min(W, H);
      sw = Math.min(W * 0.985, H * 1.44);
      sh = H * 0.96;
      edge = sw * { C: 0.136, A: 0.122, B: 0.096 }[kind];
      const f = document.createElement("canvas");
      f.width = Math.max(1, Math.round(sw * D));
      f.height = Math.max(1, Math.round(sh * D));
      const c = f.getContext("2d"),
        im = images.paper;
      c.imageSmoothingQuality = "high";
      if (sh / sw < 0.83) c.drawImage(im, 0, 0, f.width, f.height);
      else {
        let y = Math.round(sw * 0.211 * D),
          z = Math.round(sw * 0.328 * D);
        let n = Math.max(
          1,
          2 * Math.round(((f.height - y - z) / (f.width * 0.19) - 1) / 2) + 1,
        );
        if (kind === "C") {
          let lo = Math.round((f.width * 396) / 1536),
            hi = f.height - Math.round((f.width * (1024 - 423)) / 1536);
          c.drawImage(im, 0, 0, 1536, 396, 0, 0, f.width, lo);
          for (let i = 0; i < n; i++) {
            let a = lo + Math.round((i * (hi - lo)) / n),
              b = lo + Math.round(((i + 1) * (hi - lo)) / n);
            c.save();
            c.translate(0, i % 2 ? b : a);
            c.scale(1, i % 2 ? -1 : 1);
            c.drawImage(im, 0, 365, 1536, 58, 0, 0, f.width, b - a);
            c.restore();
          }
          c.drawImage(im, 0, 423, 1536, 601, 0, hi, f.width, f.height - hi);
          // Feather both joins so the repeated middle has no hard edge.
          const feather = function (sy, rows, y, fadeIn) {
            const strip = document.createElement("canvas");
            strip.width = f.width;
            strip.height = Math.max(1, Math.round((f.width * rows) / 1536));
            const s = strip.getContext("2d");
            s.imageSmoothingQuality = "high";
            s.drawImage(im, 0, sy, 1536, rows, 0, 0, strip.width, strip.height);
            const mask = s.createLinearGradient(0, 0, 0, strip.height);
            mask.addColorStop(fadeIn ? 1 : 0, "#000");
            mask.addColorStop(fadeIn ? 0 : 1, "#0000");
            s.globalCompositeOperation = "destination-in";
            s.fillStyle = mask;
            s.fillRect(0, 0, strip.width, strip.height);
            // The paper is slightly translucent, so fade the base out as the strip fades in.
            c.save();
            c.translate(0, fadeIn ? y - strip.height : y);
            c.globalCompositeOperation = "destination-out";
            c.fillStyle = mask;
            c.fillRect(0, 0, strip.width, strip.height);
            c.globalCompositeOperation = "lighter";
            c.drawImage(strip, 0, 0);
            c.restore();
          };
          feather(396, 34, lo, false);
          feather(379, 44, hi, true);
        } else {
          c.drawImage(im, 0, 0, 1536, 305, 0, 0, f.width, y);
          for (let i = 0; i < n; i++) {
            let a = y + Math.round((i * (f.height - y - z)) / n),
              b = y + Math.round(((i + 1) * (f.height - y - z)) / n);
            c.save();
            c.translate(0, i % 2 ? b : a);
            c.scale(1, i % 2 ? -1 : 1);
            c.drawImage(im, 0, 305, 1536, 223, 0, 0, f.width, b - a);
            c.restore();
          }
          c.drawImage(im, 0, 528, 1536, 496, 0, f.height - z, f.width, z);
        }
      }
      composite = f;
      background = g.createRadialGradient(
        X,
        Y,
        0,
        X,
        Y,
        Math.hypot(W, H) * 0.55,
      );
      background.addColorStop(0, "#3c2816");
      background.addColorStop(0.47, "#1b1410");
      background.addColorStop(1, "#090809");
      // Warm the canvas pipeline once, after user intent and before the sound clock.
      // Rendering a tiny sample avoids first-use stalls at the blade contact.
      if (!prepared && images.sword && W > 0 && H > 0) {
        prepared = true;
        g.save();
        g.scale(0.05, 0.05);
        for (const time of [0.38, 0.87, 1.04, 1.61, 2.25]) draw(time);
        g.restore();
        // Flush deferred paint before clearing so the browser keeps the warmup.
        try {
          g.getImageData(1, 1, 1, 1);
        } catch {
          /* Optional in a restricted canvas. */
        }
        g.clearRect(0, 0, W, H);
      }
      const pad = Math.min(sh, sw * 0.6667),
        top = pad * { A: 0.22, B: 0.245, C: 0.136 }[kind],
        bottom = pad * { A: 0.21, B: 0.195, C: 0.13 }[kind];
      return {
        left: X - sw / 2 + edge + sw * 0.008,
        top: Y - sh / 2 + top,
        width: sw - 2 * edge - sw * 0.016,
        height: sh - top - bottom,
      };
    }
    function light(x, y, r, a, color) {
      if (a <= 0 || r <= 0) return;
      g.save();
      g.globalCompositeOperation = "lighter";
      g.globalAlpha *= clamp(a);
      let grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, color);
      grad.addColorStop(0.24, color + "65");
      grad.addColorStop(1, color + "00");
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
      g.restore();
    }
    function scroll(p, opacity) {
      if (opacity < 0.001) return;
      g.save();
      g.translate(X, Y);
      g.globalAlpha = opacity;
      let dx = (sw * 0.5 - edge) * p,
        fw = composite.width,
        fh = composite.height,
        cut = Math.round((edge / sw) * fw);
      g.scale(0.89 + 0.11 * go(0.44, 1.97), 0.89 + 0.11 * go(0.44, 1.97));
      if (p > 0.0005) {
        let src = (fw / 2 - cut) * p;
        g.drawImage(
          composite,
          fw / 2 - src,
          0,
          2 * src,
          fh,
          -dx - 0.7,
          -sh / 2,
          2 * dx + 1.4,
          sh,
        );
      }
      for (let q of [-1, 1]) {
        g.drawImage(
          composite,
          q < 0 ? 0 : fw - cut,
          0,
          cut,
          fh,
          q < 0 ? -dx - edge : dx,
          -sh / 2,
          edge,
          sh,
        );
        let fog = 1 - go(1.85, 2.45);
        if (p > 0.001 && fog > 0) {
          g.save();
          g.translate(q * dx, 0);
          g.scale(-q, 1);
          g.scale(Math.min(dx, edge * 0.43), sh * 0.445);
          let grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
          grad.addColorStop(0, "#371803a8");
          grad.addColorStop(0.7, "#3315053a");
          grad.addColorStop(1, "#29130400");
          g.globalAlpha *= fog;
          g.fillStyle = grad;
          g.fillRect(0, -1, 1, 2);
          g.restore();
        }
      }
      g.restore();
    }
    function sword(q, p, alpha) {
      if (!images.sword) return;
      let arrive = v(0.25, 0.94),
        hit = v(0.94, 1.14),
        leave = go(1.24, 2.03),
        len = Math.min(H * 0.855, W * 1.02),
        dx =
          (1 - arrive ** 2.05) * U * 0.59 +
          p * (sw / 2 - edge * 0.46) +
          leave * U * 0.14,
        rot =
          0.77 -
          1.13 * (1 - arrive ** 1.8) +
          0.047 * Math.sin(hit * pi) * Math.exp(-hit * 1.8) -
          leave * 1.24,
        dy = (1 - arrive) * -0.11 * U + leave * 0.015 * U,
        w = len / 3;
      g.save();
      g.translate(X + q * dx, Y + dy);
      g.rotate(-q * rot);
      g.scale(-q, 1);
      g.globalAlpha = alpha;
      g.drawImage(images.sword, -w / 2, -len * 0.425, w, len);
      let shine = go(0.77, 0.98) * (1 - go(1.08, 1.5));
      if (shine > 0) {
        light(
          0,
          -len * 0.42 * go(0.94, 1.39),
          len * 0.062,
          shine * 0.79,
          "#ffe6a7",
        );
        light(0, len * 0.27, len * 0.068, shine * 0.6, "#fa6223");
      }
      g.restore();
    }
    function clash() {
      // The approaching mirrored blade axes intersect on the centerline.
      // Their local pivot and angle follow the same motion as sword().
      if (t >= 0.84 && t < 0.94) {
        const arrive = v(0.25, 0.94);
        const dx = (1 - arrive ** 2.05) * U * 0.59;
        const rot = 0.77 - 1.13 * (1 - arrive ** 1.8);
        const dy = (1 - arrive) * -0.11 * U;
        const intersectionY = dy - dx / Math.max(0.1, Math.tan(rot));
        g.save();
        g.translate(X, Y + intersectionY);
        g.globalCompositeOperation = "lighter";
        for (let i = 0; i < 7; i++) {
          const age = ((t - 0.84) * 13 + i * 0.17) % 1;
          const side = i % 2 ? 1 : -1;
          g.globalAlpha = (1 - age) * 0.8;
          g.strokeStyle = i % 3 ? "#ffac45" : "#fff4c4";
          g.lineWidth = 1 + (i % 2) * 0.6;
          g.beginPath();
          g.moveTo(side * U * age * 0.025, U * age * 0.012);
          g.lineTo(
            side * U * (age * 0.025 + 0.009),
            U * age * 0.012 + U * 0.007,
          );
          g.stroke();
        }
        g.restore();
      }
      const dt = t - 0.94;
      if (dt < 0 || dt > 1.12) return;
      g.save();
      g.translate(X, Y);
      // Local reflection on the polished steel at contact, then a fading hot point.
      light(0, 0, U * 0.18, Math.exp(-dt * 15) * 0.82, "#ff8c25");
      light(0, 0, U * 0.052, Math.exp(-dt * 14), "#fff5d7");
      light(0, 0, U * 0.019, Math.exp(-dt * 9), "#ffcb79");
      // Two ragged sprays following the metal. Tiny secondary fragments depart later.
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i],
          seconds = dt - s.delay;
        if (seconds <= 0) continue;
        const age = seconds / (s.life * 0.85);
        if (age >= 1) continue;
        const bias = i % 5 < 3 ? -0.45 : 2.78;
        const angle = bias + (s.angle - pi) * (i % 4 === 0 ? 0.47 : 0.18);
        const velocity = 0.27 + s.speed * (i < 17 ? 4.3 : 2.82);
        const dist =
          (U * velocity * (1 - Math.exp(-s.drag * seconds))) / s.drag;
        const x = Math.cos(angle) * dist,
          y =
            Math.sin(angle) * dist + U * (0.47 + s.curl * 0.16) * seconds ** 2;
        const len = (i < 17 ? 0.021 : 0.002 + 0.005 * s.speed) * U * (1 - age);
        const tx = Math.cos(angle) * len,
          ty = (Math.sin(angle) + seconds * 0.8) * len;
        const alpha = (1 - age) ** 1.3,
          size = 0.53 + s.width * 0.45;
        // Streaks taper to zero at the tail, with warm edges visible on ivory paper.
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = alpha * 0.86;
        const gradient = g.createLinearGradient(x - tx, y - ty, x, y);
        gradient.addColorStop(0, "#e3450000");
        gradient.addColorStop(0.78, "#f9790c");
        gradient.addColorStop(1, "#fff4b1");
        g.strokeStyle = gradient;
        g.lineWidth = size;
        g.beginPath();
        g.moveTo(x - tx, y - ty);
        g.lineTo(x, y);
        g.stroke();
        if (i < 28) light(x, y, size * 4.3, 0.35, "#ff7b19");
        g.globalCompositeOperation = "lighter";
        g.fillStyle = i < 24 ? "#fff4db" : "#ffb34f";
        g.beginPath();
        g.arc(x, y, size * (i < 24 ? 0.78 : 0.52), 0, 2 * pi);
        g.fill();
      }
      g.restore();
    }
    function draw(time) {
      t = Math.max(0, Math.min(3.1, Number.isFinite(time) ? time : 0));
      // The last half second is a DOM text fade on a stationary sheet.
      if (settled && t >= 2.51) return;
      settled = t >= 2.51;
      g.clearRect(0, 0, W, H);
      let fade = go(0.06, 0.5);
      if (!fade) return;
      g.globalAlpha = fade;
      g.fillStyle = background;
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
      let open = v(1.25, 2.51),
        p = sm(1 - (1 - open) ** 1.56);
      scroll(p, go(0.59, 1.21));
      let sa = go(0.23, 0.55) * (1 - go(1.42, 1.98));
      if (sa > 0) {
        sword(-1, p, sa);
        sword(1, p, sa);
      }
      if (images.sword) clash();
    }
    function destroy() {
      composite = null;
    }
    return { resize, draw, destroy };
  };
})();
