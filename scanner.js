// ตัวสแกนบาร์โค้ด Code 128 ผ่านกล้อง (เขียนเองเพราะโหลดไลบรารีจากอินเทอร์เน็ตไม่ได้ ไม่ต้องใช้เน็ต)
// ใช้ BarcodeDetector ของเบราว์เซอร์ถ้ามี (Chrome/Edge บนแอนดรอยด์) ถ้าไม่มีใช้ตัวถอดรหัสของเราเอง
(function () {
  "use strict";
  var PAT = ["212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313", "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412", "211214", "211232", "2331112"].map(function (s) { return s.split("").map(Number); });

  // ---- ถอดรหัสจากความกว้างแท่ง/ช่องว่าง ----
  // เทียบแบบ "ระยะขอบถึงขอบ" (แท่ง+ช่องว่างที่ติดกัน) เพราะหมึกพิมพ์ที่แผ่/ภาพเบลอทำให้แท่งดำหนาขึ้นและช่องขาวบางลง
  // เท่าๆ กัน ผลรวมของคู่จึงไม่เพี้ยน (วิธีมาตรฐานของ Code 128) ทำให้อ่านบัตรจริงที่พิมพ์ไม่คมได้
  function matchSymbol(runs, i, len, mod) {
    var best = -1, bestErr = Infinity, lo = len === 7 ? 106 : 0, hi = len === 7 ? 106 : 105;
    // d = หมึกบวมกี่โมดูล (แท่งดำกว้างขึ้น d ช่องว่างแคบลง d) รหัสที่พิมพ์/ถ่ายจริงมักมีค่านี้ ต้องลองหลายค่า
    for (var di = -4; di <= 7; di++) {
      var d = di * 0.1;
      for (var v = lo; v <= hi; v++) {
        var p = PAT[v], err = 0, ok = true;
        for (var k = 0; k < len; k++) {
          var x = runs[i + k] / mod - ((k & 1) === 0 ? d : -d) - p[k];
          if (x > 0.7 || x < -0.7) { ok = false; break; }
          err += x * x;
        }
        if (ok && err < bestErr) { bestErr = err; best = v; }
      }
    }
    return bestErr < 0.9 ? best : -1;
  }

  function valuesToText(vals) {
    var mode = vals[0] === 103 ? "A" : vals[0] === 104 ? "B" : "C", out = "";
    for (var i = 1; i < vals.length; i++) {
      var v = vals[i];
      if (v === 99) { mode = "C"; continue; }
      if (v === 100) { if (mode !== "B") { mode = "B"; continue; } }
      if (v === 101) { if (mode !== "A") { mode = "A"; continue; } }
      if (v >= 96) { continue; }
      if (mode === "C") { out += (v < 10 ? "0" : "") + v; }
      else if (mode === "B") { out += String.fromCharCode(v + 32); }
      else { out += String.fromCharCode(v < 64 ? v + 32 : v - 64); }
    }
    return out;
  }

  function decodeRuns(runs, firstDark) {
    var n = runs.length;
    for (var s = firstDark ? 0 : 1; s + 6 < n; s += 2) {
      var T = 0, k;
      for (k = 0; k < 6; k++) T += runs[s + k];
      var mod = T / 11;
      if (mod < 0.9) continue;
      var start = matchSymbol(runs, s, 6, mod);
      if (start < 103 || start > 105) continue;
      if (s > 0 && runs[s - 1] < mod * 3) continue; // ต้องมีที่ว่างหน้ารหัส
      var vals = [start], pos = s + 6, done = false;
      while (pos + 6 <= n) {
        if (pos + 7 <= n) {
          var T7 = 0;
          for (k = 0; k < 7; k++) T7 += runs[pos + k];
          if (matchSymbol(runs, pos, 7, T7 / 13) === 106) { done = true; break; }
        }
        var T6 = 0;
        for (k = 0; k < 6; k++) T6 += runs[pos + k];
        var v = matchSymbol(runs, pos, 6, T6 / 11);
        if (v < 0) break;
        vals.push(v);
        pos += 6;
      }
      if (!done || vals.length < 3) continue;
      var sum = vals[0];
      for (var j = 1; j < vals.length - 1; j++) sum += vals[j] * j;
      if (sum % 103 !== vals[vals.length - 1]) continue; // เช็กซัมไม่ตรง = อ่านผิด ทิ้ง
      var text = valuesToText(vals.slice(0, -1));
      if (text) return text;
    }
    return null;
  }

  // หาตำแหน่งขอบ (ขาว<->ดำ) จากความชันของความสว่าง วิธีนี้ทนภาพเบลอ/แสงไม่เท่ากันได้ดีกว่าตัดขาวดำด้วยค่าคงที่
  function edgeRuns(gray) {
    var n = gray.length, G = new Float32Array(n), i, lo = 255, hi = 0;
    for (i = 0; i < n; i++) { if (gray[i] < lo) lo = gray[i]; if (gray[i] > hi) hi = gray[i]; }
    if (hi - lo < 40) return null;
    for (i = 0; i < n - 1; i++) G[i] = gray[i + 1] - gray[i];
    var T = (hi - lo) * 0.12, edges = [], signs = [];
    for (i = 1; i < n - 2; i++) {
      var sg = G[i] < 0 ? -1 : 1, a = G[i] * sg;
      if (a < T) continue;
      var gp = G[i - 1] * sg, gn = G[i + 1] * sg;
      gp = gp > 0 ? gp : 0; gn = gn > 0 ? gn : 0;
      if (a < gp || a <= gn) continue; // ต้องเป็นยอดของความชัน (ขอบที่เบลอจะกระจายหลายจุด)
      var denom = gp - 2 * a + gn, off = denom !== 0 ? 0.5 * (gp - gn) / denom : 0;
      var pos = i + 0.5 + Math.max(-1, Math.min(1, off)), k = signs.length - 1;
      if (k >= 0 && signs[k] === sg) { // ขอบซ้อนทิศเดียวกัน เก็บอันที่ชันกว่า
        if (a > edges[k].a) { edges[k] = { p: pos, a: a }; }
        continue;
      }
      edges.push({ p: pos, a: a }); signs.push(sg);
    }
    if (edges.length < 20) return null;
    var runs = [];
    for (i = 1; i < edges.length; i++) runs.push(edges[i].p - edges[i - 1].p);
    return { runs: runs, firstDark: signs[0] < 0 };
  }

  // ---- Code 39 (บัตรนักเรียนหลายที่ใช้ชนิดนี้) ----
  var C39 = { "nnnwwnwnn":"0","wnnwnnnnw":"1","nnwwnnnnw":"2","wnwwnnnnn":"3","nnnwwnnnw":"4","wnnwwnnnn":"5","nnwwwnnnn":"6",
    "nnnwnnwnw":"7","wnnwnnwnn":"8","nnwwnnwnn":"9","wnnnnwnnw":"A","nnwnnwnnw":"B","wnwnnwnnn":"C","nnnnwwnnw":"D","wnnnwwnnn":"E",
    "nnwnwwnnn":"F","nnnnnwwnw":"G","wnnnnwwnn":"H","nnwnnwwnn":"I","nnnnwwwnn":"J","wnnnnnnww":"K","nnwnnnnww":"L","wnwnnnnwn":"M",
    "nnnnwnnww":"N","wnnnwnnwn":"O","nnwnwnnwn":"P","nnnnnnwww":"Q","wnnnnnwwn":"R","nnwnnnwwn":"S","nnnnwnwwn":"T","wwnnnnnnw":"U",
    "nwwnnnnnw":"V","wwwnnnnnn":"W","nwnnwnnnw":"X","wwnnwnnnn":"Y","nwwnwnnnn":"Z","nwnnnnwnw":"-","wwnnnnwnn":".","nwwnnnwnn":" ",
    "nwnnwnwnn":"*" };
  function c39char(runs, i) {
    var w = runs.slice(i, i + 9), sorted = w.slice().sort(function (a, b) { return b - a; });
    if (sorted[2] < sorted[3] * 1.4) return null;
    var thr = (sorted[2] + sorted[3]) / 2, key = "";
    for (var k = 0; k < 9; k++) key += w[k] > thr ? "w" : "n";
    return C39[key] || null;
  }
  function decodeCode39(runs, firstDark) {
    for (var s = firstDark ? 0 : 1; s + 9 <= runs.length; s += 2) {
      if (c39char(runs, s) !== "*") continue;
      var text = "", pos = s + 10, ok = false;
      while (pos + 9 <= runs.length) {
        var ch = c39char(runs, pos);
        if (!ch) break;
        if (ch === "*") { ok = true; break; }
        text += ch; pos += 10;
      }
      if (ok && text.length >= 3) return text;
    }
    return null;
  }

  function decodeLine(gray) {
    var er = edgeRuns(gray);
    if (!er) return null;
    var runs = er.runs, firstDark = er.firstDark;
    var rev = runs.slice().reverse();
    var revFirstDark = ((runs.length - 1) % 2 === 0) ? firstDark : !firstDark;
    return decodeRuns(runs, firstDark) || decodeRuns(rev, revFirstDark) || decodeCode39(runs, firstDark) || decodeCode39(rev, revFirstDark);
  }

  // ---- อ่านจากภาพ: ลองเส้นสแกนหลายมุม (บัตรที่ถือเอียงหรือหมุนตั้ง ก็ยังอ่านได้) ----
  var ANGLES_FAST = [0, 90, -8, 8, 82, 98];
  var ANGLES_FULL = [0, 90, -6, 6, 84, 96, -12, 12, 78, 102, -18, 18, 72, 108, -25, 25, 65, 115, -35, 35, 55, 125, 45, 135];

  function toGray(img) {
    var w = img.width, h = img.height, d = img.data, g = new Float32Array(w * h);
    for (var i = 0, j = 0; j < g.length; i += 4, j++) g[j] = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
    return { w: w, h: h, g: g };
  }

  function sampleLine(im, px, py, ux, uy, t0, t1) {
    var n = Math.floor(t1 - t0), out = new Float32Array(n), w = im.w, h = im.h, g = im.g;
    for (var k = 0; k < n; k++) {
      var x = px + ux * (t0 + k), y = py + uy * (t0 + k);
      var xi = x | 0, yi = y | 0;
      if (xi < 0 || yi < 0 || xi >= w - 1 || yi >= h - 1) { out[k] = 255; continue; }
      var fx = x - xi, fy = y - yi, o = yi * w + xi;
      out[k] = g[o] * (1 - fx) * (1 - fy) + g[o + 1] * fx * (1 - fy) + g[o + w] * (1 - fx) * fy + g[o + w + 1] * fx * fy;
    }
    return out;
  }

  function scanAngle(im, deg, lines) {
    var r = deg * Math.PI / 180, ux = Math.cos(r), uy = Math.sin(r), nx = -uy, ny = ux;
    var cx = im.w / 2, cy = im.h / 2, half = (Math.abs(nx) * im.w + Math.abs(ny) * im.h) / 2 * 0.9;
    var L = Math.sqrt(im.w * im.w + im.h * im.h) / 2;
    for (var i = 0; i < lines; i++) {
      var off = lines === 1 ? 0 : (i / (lines - 1) * 2 - 1) * half;
      // เรียงจากกลางภาพออกด้านนอก
      off = [0, 0.5, -0.5, 0.25, -0.25, 0.75, -0.75, 1, -1, 0.125, -0.125, 0.375, -0.375, 0.625, -0.625, 0.875, -0.875][i % 17] * half;
      var px = cx + nx * off, py = cy + ny * off;
      var t = decodeLine(sampleLine(im, px, py, ux, uy, -L, L));
      if (t) return t;
    }
    return null;
  }

  function decodeImageData(img, full) {
    var im = toGray(img), angles = full ? ANGLES_FULL : ANGLES_FAST, lines = full ? 17 : 9;
    for (var a = 0; a < angles.length; a++) {
      var t = scanAngle(im, angles[a], lines);
      if (t) return t;
    }
    return null;
  }

  // ---- กล้อง ----
  var stream = null, timer = null, detector = null, canvas = null, ctx = null;

  function canUseCamera() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && window.isSecureContext;
  }

  async function start(video, onCode, onError) {
    stop();
    if (!canUseCamera()) {
      onError(window.isSecureContext ? "เบราว์เซอร์นี้เปิดกล้องไม่ได้" : "ต้องเปิดผ่านที่อยู่ https:// ถึงจะใช้กล้องได้");
      return false;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    } catch (e) {
      onError(e && e.name === "NotAllowedError" ? "ไม่ได้อนุญาตให้ใช้กล้อง ให้กดไอคอนกุญแจข้างช่องที่อยู่เว็บ แล้วเลือกอนุญาตกล้อง"
                                                 : "เปิดกล้องไม่สำเร็จ: " + (e && e.name));
      return false;
    }
    video.srcObject = stream;
    video.setAttribute("playsinline", "");
    await video.play();
    detector = null;
    if ("BarcodeDetector" in window) {
      try {
        var fm = await window.BarcodeDetector.getSupportedFormats();
        var want = fm.filter(function (f) { return f !== "qr_code" && f !== "data_matrix" && f !== "aztec" && f !== "pdf417" && f !== "unknown"; });
        if (want.length) detector = new window.BarcodeDetector({ formats: want });
      } catch (e) { detector = null; }
    }
    canvas = canvas || document.createElement("canvas");
    ctx = canvas.getContext("2d", { willReadFrequently: true });
    var busy = false, frame = 0;
    timer = setInterval(async function () {
      if (busy || video.readyState < 2) return;
      busy = true;
      try {
        var code = null;
        if (detector) {
          var r = await detector.detect(video);
          if (r && r.length) code = r[0].rawValue;
        }
        if (!code) {
          canvas.width = video.videoWidth; canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0);
          code = decodeImageData(ctx.getImageData(0, 0, canvas.width, canvas.height), (++frame % 3) === 0);
        }
        if (code) onCode(code);
      } catch (e) { /* ข้ามเฟรมที่อ่านไม่ได้ */ }
      busy = false;
    }, 120);
    return true;
  }

  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
  }

  // อ่านจากรูปนิ่ง (ถ่ายจากกล้องของเครื่องโดยตรง ได้ภาพคมกว่า) คืน Promise<string|null>
  async function decodeFile(file) {
    var bmp = await createImageBitmap(file), maxw = 1800, sc = Math.min(1, maxw / Math.max(bmp.width, bmp.height));
    var c = document.createElement("canvas"); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
    var x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(bmp, 0, 0, c.width, c.height);
    if ("BarcodeDetector" in window) {
      try {
        var fm = await window.BarcodeDetector.getSupportedFormats();
        var want = fm.filter(function (f) { return ["qr_code", "data_matrix", "aztec", "pdf417", "unknown"].indexOf(f) < 0; });
        var r = await new window.BarcodeDetector({ formats: want }).detect(c);
        if (r && r.length) return r[0].rawValue;
      } catch (e) { /* ใช้ตัวถอดรหัสของเราต่อ */ }
    }
    return decodeImageData(x.getImageData(0, 0, c.width, c.height), true);
  }

  window.Code128Scanner = { decodeFile: decodeFile, start: start, stop: stop, decodeImageData: decodeImageData, canUseCamera: canUseCamera,
                            usingNative: function () { return !!detector; } };
})();
