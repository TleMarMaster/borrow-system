(function () {
  "use strict";
  var CFG = window.BW_CONFIG || {};
  var root = document.getElementById("root");
  var ADMIN_KEY = "bw-admin-session";
  var PAT = ["212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313", "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412", "211214", "211232", "2331112"];
  var LOAN_DAYS = 7;

  /* ---------- ตัวช่วย ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function fmt(d) { try { return new Date(d).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" }); } catch (e) { return d; } }
  function fmtDate(d) { try { return new Date(d).toLocaleDateString("th-TH", { dateStyle: "medium" }); } catch (e) { return d; } }
  function $(id) { return document.getElementById(id); }
  function ico(n) { return '<svg class="ico" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function getAdmin() { try { var s = JSON.parse(sessionStorage.getItem(ADMIN_KEY) || "null"); return s && s.exp > Date.now() ? s : null; } catch (e) { return null; } }
  function setAdmin(s) { try { s ? sessionStorage.setItem(ADMIN_KEY, JSON.stringify(s)) : sessionStorage.removeItem(ADMIN_KEY); } catch (e) { /* ไม่เป็นไร */ } }
  function configured() { return CFG.url && CFG.anonKey; }
  function each(sel, fn, scope) { Array.prototype.forEach.call((scope || document).querySelectorAll(sel), fn); }

  // ย่อรูปในเครื่องก่อนส่ง (JPEG ด้านยาวสุด max px) ได้ data URL เล็ก ๆ ประมาณ 15-40 KB
  function shrink(file, max, quality) {
    return new Promise(function (resolve, reject) {
      function draw(src, w, h) {
        var k = Math.min(1, max / Math.max(w, h)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height);
        var out = c.toDataURL("image/jpeg", quality || 0.8);
        if (out.length > 190000) out = c.toDataURL("image/jpeg", 0.55);
        out.length > 190000 ? reject(new Error("รูปใหญ่เกินไป")) : resolve(out);
      }
      if (window.createImageBitmap) { createImageBitmap(file).then(function (b) { draw(b, b.width, b.height); }, function () { reject(new Error("อ่านรูปไม่ได้")); }); return; }
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () { draw(img, img.width, img.height); URL.revokeObjectURL(url); };
      img.onerror = function () { reject(new Error("อ่านรูปไม่ได้")); };
      img.src = url;
    });
  }
  // ตัวครอบรูป: ลากเพื่อเลื่อน ซูม หมุน แล้วตัดเป็นสี่เหลี่ยมจัตุรัส (รูปหน้าแสดงเป็นวงกลม)
  function crop(file, out, round) {
    return new Promise(function (resolve, reject) {
      var VW = Math.min(320, window.innerWidth - 56), img = new Image(), url = URL.createObjectURL(file);
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("อ่านรูปไม่ได้ ลองรูปอื่น")); };
      img.onload = function () {
        var iw = img.naturalWidth, ih = img.naturalHeight, base = VW / Math.min(iw, ih), zoom = 1, ox = 0, oy = 0, ang = 0;
        var ov = document.createElement("div");
        ov.className = "crop-ov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "ตัดรูป");
        ov.innerHTML = '<div class="crop-box"><h2>จัดรูปให้พอดีกรอบ</h2><p class="note">ลากรูปเพื่อเลื่อน · เลื่อนแถบเพื่อซูม/หมุน</p>' +
          '<div class="crop-view' + (round ? " round" : "") + '" style="width:' + VW + "px;height:" + VW + 'px"><canvas width="' + VW + '" height="' + VW + '"></canvas></div>' +
          '<label class="crop-l">ซูม<input type="range" id="cz" min="0.3" max="4" step="0.01" value="1"></label>' +
          '<label class="crop-l">หมุน<input type="range" id="ca" min="-180" max="180" step="1" value="0"></label>' +
          '<div class="row" style="justify-content:center"><button type="button" class="btn sm" id="cl">↺ 90°</button><button type="button" class="btn sm" id="cr">↻ 90°</button><button type="button" class="btn sm" id="cf">กลับด้าน</button><button type="button" class="btn sm" id="c0">รีเซ็ต</button></div>' +
          '<div class="row" style="justify-content:flex-end;margin-top:12px"><button type="button" class="btn" id="cx">ยกเลิก</button><button type="button" class="btn primary" id="co">ใช้รูปนี้</button></div></div>';
        document.body.appendChild(ov);
        var cv = ov.querySelector("canvas"), flip = 1;
        function paint(c, size) {
          var k = size / VW, x = c.getContext("2d");
          x.fillStyle = "#fff"; x.fillRect(0, 0, size, size);
          x.save(); x.translate(size / 2 + ox * k, size / 2 + oy * k); x.rotate(ang * Math.PI / 180); x.scale(base * zoom * k * flip, base * zoom * k);
          x.drawImage(img, -iw / 2, -ih / 2); x.restore();
        }
        function draw() { paint(cv, VW); }
        function done(v, err) { document.removeEventListener("keydown", key); ov.remove(); URL.revokeObjectURL(url); err ? reject(err) : resolve(v); }
        function key(e) { if (e.key === "Escape") done(null, new Error("")); }
        document.addEventListener("keydown", key);
        var drag = null;
        cv.style.touchAction = "none";
        cv.addEventListener("pointerdown", function (e) { drag = { x: e.clientX, y: e.clientY, ox: ox, oy: oy }; cv.setPointerCapture(e.pointerId); });
        cv.addEventListener("pointermove", function (e) { if (!drag) return; ox = drag.ox + e.clientX - drag.x; oy = drag.oy + e.clientY - drag.y; draw(); });
        cv.addEventListener("pointerup", function () { drag = null; });
        cv.addEventListener("wheel", function (e) { e.preventDefault(); zoom = Math.max(0.3, Math.min(4, zoom * (e.deltaY < 0 ? 1.06 : 0.94))); ov.querySelector("#cz").value = zoom; draw(); }, { passive: false });
        ov.querySelector("#cz").oninput = function () { zoom = +this.value; draw(); };
        ov.querySelector("#ca").oninput = function () { ang = +this.value; draw(); };
        function setAng(a) { ang = ((a + 540) % 360) - 180; ov.querySelector("#ca").value = ang; draw(); }
        ov.querySelector("#cl").onclick = function () { setAng(ang - 90); };
        ov.querySelector("#cr").onclick = function () { setAng(ang + 90); };
        ov.querySelector("#cf").onclick = function () { flip = -flip; draw(); };
        ov.querySelector("#c0").onclick = function () { zoom = 1; ox = oy = 0; flip = 1; ov.querySelector("#cz").value = 1; setAng(0); };
        ov.querySelector("#cx").onclick = function () { done(null, new Error("")); };
        ov.querySelector("#co").onclick = function () {
          var c = document.createElement("canvas"); c.width = c.height = out; paint(c, out);
          var d = c.toDataURL("image/jpeg", 0.82); if (d.length > 190000) d = c.toDataURL("image/jpeg", 0.6);
          d.length > 190000 ? done(null, new Error("รูปใหญ่เกินไป")) : done(d);
        };
        draw();
      };
      img.src = url;
    });
  }
  function pic(src, name, cls) { // รูปจริง หรือวงกลม/ช่องตัวอักษรแรกถ้าไม่มีรูป
    return src ? '<img class="' + (cls || "thumb") + '" src="' + esc(src) + '" alt="">' : '<span class="ph ' + (cls || "thumb") + '" aria-hidden="true">' + esc((name || "?").charAt(0)) + "</span>";
  }
  function avatar(photo, name, big) { return photo ? '<img src="' + esc(photo) + '" alt="">' : esc((name || "?").charAt(0)); }

  function http(method, path, body, useAdmin) {
    var adm = useAdmin ? getAdmin() : null;
    if (useAdmin && !adm) return Promise.reject(new Error("หมดเวลาการล็อกอิน กรุณาเข้าสู่ระบบใหม่"));
    return fetch(CFG.url.replace(/\/$/, "") + path, {
      method: method,
      headers: { "apikey": CFG.anonKey, "Authorization": "Bearer " + (adm ? adm.token : CFG.anonKey), "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body)
    }).then(function (r) {
      return r.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { /* ไม่ใช่ JSON */ }
        if (!r.ok) {
          if (r.status === 401 && useAdmin) setAdmin(null);
          throw new Error((j && (j.message || j.error_description || j.msg)) || ("ผิดพลาด " + r.status));
        }
        return j;
      });
    }, function () { throw new Error("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ตรวจสอบอินเทอร์เน็ต"); });
  }
  function rpc(name, args, admin) { return http("POST", "/rest/v1/rpc/" + name, args || {}, admin); }
  function get(path) { return http("GET", "/rest/v1/" + path, undefined, true); }

  /* ---------- Code 128 (ชุด B) สำหรับพิมพ์บาร์โค้ดวัสดุ ---------- */
  function code128svg(text, h) {
    var vals = [104], sum = 104, i, v;
    for (i = 0; i < text.length; i++) { v = text.charCodeAt(i) - 32; if (v < 0 || v > 95) v = 0; vals.push(v); sum += v * (i + 1); }
    vals.push(sum % 103); vals.push(106);
    var x = 10, bars = "", p, k, w;
    vals.forEach(function (val) {
      p = PAT[val];
      for (k = 0; k < p.length; k++) { w = +p[k]; if (k % 2 === 0) bars += '<rect x="' + x + '" y="0" width="' + w + '" height="' + h + '"/>'; x += w; }
    });
    x += 10;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + x + " " + h + '" role="img" aria-label="บาร์โค้ด ' + esc(text) + '" preserveAspectRatio="none"><rect width="' + x + '" height="' + h + '" fill="#fff"/><g fill="#000">' + bars + "</g></svg>";
  }

  /* ---------- เส้นทาง ---------- */
  var cleanup = null;
  function route() {
    if (cleanup) { try { cleanup(); } catch (e) { /* ไม่เป็นไร */ } cleanup = null; }
    if (window.Code128Scanner) window.Code128Scanner.stop();
    document.body.classList.remove("menu-open");
    var h = location.hash || "#/";
    if (!configured()) { document.body.className = ""; root.innerHTML = '<div class="container" style="max-width:640px;margin:40px auto;padding:0 16px"><div class="panel"><h1>ยังไม่ได้ตั้งค่าฐานข้อมูล</h1><p>เปิดไฟล์ <code>config.js</code> แล้วใส่ Project URL และ anon key จาก Supabase</p></div></div>'; return; }
    if (h.indexOf("#/admin") === 0) {
      if (!getAdmin()) return login(h);
      var page = h.split("/")[2] || "";
      return adminPage(page);
    }
    if (h.indexOf("#/login") === 0) return login("#/admin");
    return borrowPage();
  }
  window.addEventListener("hashchange", route);

  /* =====================================================================
     หน้ายืมวัสดุ (นักศึกษา) — หน้าตาเดียวกับระบบเดิม
     ===================================================================== */
  function borrowPage() {
    document.body.className = "bw-body";
    root.innerHTML =
      '<header class="bw-top"><span class="mark" aria-hidden="true"></span><div><strong>ยืมวัสดุ</strong><small>แผนกวิชาเทคโนโลยีคอมพิวเตอร์</small></div></header>' +
      '<ol class="bw-steps" id="steps" aria-label="ขั้นตอน"><li data-s="1"><b>1</b><span>บัตร + PIN</span></li><li data-s="2"><b>2</b><span>สแกนของ</span></li><li data-s="3"><b>3</b><span>ยืนยัน</span></li></ol>' +
      '<main class="bw" id="app"><div id="msg" class="flash" role="status" aria-live="polite" hidden></div>' +
      '<section id="view-card" hidden><div class="hero"><div class="idcard" aria-hidden="true"><i class="idcard-photo"></i><i class="idcard-l1"></i><i class="idcard-l2"></i><i class="idcard-bars"></i></div><h1>สแกนบัตรนักศึกษา</h1><p>เล็งกล้องไปที่บาร์โค้ดใต้รูปบนบัตรของคุณ</p></div>' +
      '<div class="vf" id="vf-card" hidden><video class="cam" id="cam-card" playsinline muted></video><div class="vf-frame"><i></i></div><p class="vf-hint">ถือบัตรนิ่งๆ ห่างประมาณ 15–20 ซม. ให้บาร์โค้ดอยู่ในกรอบ</p></div>' +
      '<button type="button" class="btn primary big camera-btn" data-camera>เปิดกล้องสแกนบัตร</button>' +
      '<label class="btn big wide photo">ถ่ายรูปบาร์โค้ดแทน<input type="file" accept="image/*" capture="environment" data-photo hidden></label>' +
      '<form class="manual" data-scan-form><label for="code-card">ใช้เครื่องยิง USB หรือพิมพ์รหัสบัตร</label><div class="row"><input id="code-card" name="code" type="text" autocomplete="off" autocapitalize="characters" maxlength="40" spellcheck="false" placeholder="ยิงบาร์โค้ดที่นี่"><button class="btn" type="submit">ตกลง</button></div></form>' +
      '<p class="note center">ใช้บัตรของตัวเองเท่านั้น ทุกรายการยืมบันทึกชื่อและเวลาไว้</p><p class="linkrow note"><a href="#/admin">สำหรับผู้ดูแล</a></p></section>' +

      '<section id="view-pin" hidden><div class="who-card"><div class="avatar lg" id="pin-av" aria-hidden="true"></div><div><strong id="pin-name"></strong><div class="note" id="pin-sub"></div></div><button type="button" class="btn" data-back>ไม่ใช่ฉัน</button></div>' +
      '<form class="panel pinbox" id="form-pin" autocomplete="off"><h2>ใส่ PIN ของคุณ</h2><input id="pin-input" name="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="one-time-code" class="pin-field" aria-label="PIN" placeholder="••••"><button class="btn primary big wide" type="submit">ตกลง</button><p class="note center">ลืม PIN? แจ้งอาจารย์/เจ้าหน้าที่เพื่อรีเซ็ต แล้วตั้งใหม่ด้วยตัวเอง</p></form></section>' +

      '<section id="view-reg" hidden><div class="who-card"><div class="avatar lg" id="reg-av" aria-hidden="true"></div><div><strong id="reg-name"></strong><div class="note" id="reg-sub"></div></div><button type="button" class="btn" data-back>ไม่ใช่ฉัน</button></div>' +
      '<form class="panel pinbox" id="form-reg" autocomplete="off"><h2>ตั้ง PIN ครั้งแรก</h2><p class="note">ตั้งตัวเลข 4–8 หลักที่จำง่ายและไม่บอกใคร เจ้าหน้าที่ไม่สามารถดู PIN ของคุณได้</p>' +
      '<label for="reg-pin">PIN ใหม่</label><input id="reg-pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="new-password" class="pin-field" placeholder="••••">' +
      '<label for="reg-pin2">ใส่ PIN อีกครั้ง</label><input id="reg-pin2" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="new-password" class="pin-field" placeholder="••••">' +
      '<button class="btn primary big wide" type="submit">ตั้ง PIN และเริ่มยืม</button></form></section>' +

      '<section id="view-new" hidden><div class="who-card"><div class="avatar lg" aria-hidden="true">+</div><div><strong>สมัครใช้งานครั้งแรก</strong><div class="note">รหัสบัตรที่สแกน: <code id="new-code"></code></div></div><button type="button" class="btn" data-back>ยกเลิก</button></div>' +
      '<form class="panel pinbox" id="form-new" autocomplete="off"><h2>กรอกข้อมูลของคุณ</h2>' +
      '<label for="new-name">ชื่อ-นามสกุล</label><input id="new-name" type="text" maxlength="80" autocomplete="name" required>' +
      '<label for="new-group">ห้อง/กลุ่ม (ถ้ามี)</label><input id="new-group" type="text" maxlength="30">' +
      '<label>รูปของคุณ (ไม่บังคับ แต่ช่วยให้ผู้ดูแลจำได้)</label><div class="row" style="align-items:center"><span id="new-prev" class="avatar lg" aria-hidden="true">?</span><label class="btn">ถ่ายรูป<input data-newphoto type="file" accept="image/*" capture="user" hidden></label><label class="btn">เลือกจากเครื่อง<input data-newphoto type="file" accept="image/*" hidden></label></div>' +
      '<label for="new-pin">ตั้ง PIN (ตัวเลข 4–8 หลัก)</label><input id="new-pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="new-password" class="pin-field" placeholder="••••">' +
      '<label for="new-pin2">ใส่ PIN อีกครั้ง</label><input id="new-pin2" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="new-password" class="pin-field" placeholder="••••">' +
      '<button class="btn primary big wide" type="submit">สมัครและเริ่มยืม</button><p class="note center">รหัสนักศึกษาใช้ค่าจากบาร์โค้ดบนบัตรที่สแกน แก้ไม่ได้ เจ้าหน้าที่ดู PIN ของคุณไม่ได้</p></form></section>' +

      '<section id="view-cart" hidden><div class="who-card"><div class="avatar lg" id="who-av" aria-hidden="true"></div><div><strong id="who-name"></strong><div class="note" id="who-sub"></div></div><button type="button" class="btn" id="btn-cancel">ไม่ใช่ฉัน</button></div>' +
      '<p id="selfie-row" class="selfie"><span class="note" id="selfie-t"></span> <label class="btn sm">ถ่ายรูปใหม่<input data-myphoto type="file" accept="image/*" capture="user" hidden></label> <label class="btn sm">เลือกรูปจากเครื่อง<input data-myphoto type="file" accept="image/*" hidden></label></p>' +
      '<div class="panel"><h2>สแกนของที่จะยืม</h2><p class="note">สแกนซ้ำเพื่อเพิ่มจำนวน</p>' +
      '<div class="vf" id="vf-item" hidden><video class="cam" id="cam-item" playsinline muted></video><div class="vf-frame"><i></i></div><p class="vf-hint">เล็งบาร์โค้ดที่ติดบนของ</p></div>' +
      '<button type="button" class="btn primary big camera-btn" data-camera>เปิดกล้องสแกนของ</button>' +
      '<label class="btn wide photo">ถ่ายรูปบาร์โค้ดแทน<input type="file" accept="image/*" capture="environment" data-photo hidden></label>' +
      '<form class="manual" data-scan-form><label for="code-item">ใช้เครื่องยิง USB หรือพิมพ์รหัส</label><div class="row"><input id="code-item" name="code" type="text" autocomplete="off" autocapitalize="characters" maxlength="40" spellcheck="false" placeholder="ยิงบาร์โค้ดที่นี่"><button class="btn" type="submit">เพิ่ม</button></div></form></div>' +
      '<div id="last" class="last" hidden></div>' +
      '<div class="panel"><div class="panel-h"><h2>รายการที่จะยืม</h2><span class="note" id="cart-count"></span></div><div class="empty sm" id="cart-empty"><strong>ยังไม่มีของในรายการ</strong><p>สแกนของชิ้นแรกได้เลย</p></div><ul class="cart" id="cart-body"></ul></div>' +
      '<div class="bw-bar"><div class="bw-bar-i"><div><small>รวม</small><b id="bar-total">0</b></div><button type="button" class="btn primary big" id="btn-confirm" disabled>ยืนยันการยืม</button></div></div></section>' +

      '<section id="view-done" hidden><div class="done"><div class="done-ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h1>ยืมสำเร็จ</h1><p><strong id="done-name"></strong></p>' +
      '<dl class="kv"><div><dt>เลขที่รายการ</dt><dd><code class="big" id="done-code"></code></dd></div><div><dt>กำหนดคืน</dt><dd><strong id="done-due"></strong> (<span id="done-days"></span> วัน)</dd></div></dl>' +
      '<div id="done-items" class="note center"></div><button type="button" class="btn primary big wide" id="btn-new">เสร็จสิ้น (คนถัดไป)</button><p class="note center">หน้านี้กลับไปหน้าแรกเองอัตโนมัติ</p></div></section></main>';

    var views = { card: $("view-card"), pin: $("view-pin"), reg: $("view-reg"), nw: $("view-new"), cart: $("view-cart"), done: $("view-done") };
    var st = { active: false, token: "", name: "", code: "", cart: [], pre: null, photo: null }, newPhoto = null;
    var justAdded = "", cameraOn = false, lastCode = "", lastSeen = 0, busy = false, doneTimer = null, msgTimer = null, current = "", alive = true, audio = null;
    cleanup = function () { alive = false; clearTimeout(doneTimer); clearTimeout(msgTimer); };

    function total() { return st.cart.reduce(function (a, c) { return a + c.qty; }, 0); }
    function show(name) {
      Object.keys(views).forEach(function (k) { views[k].hidden = k !== name; });
      document.body.dataset.step = (name === "card" || name === "pin" || name === "reg" || name === "nw") ? "1" : name === "cart" ? "2" : "4";
      if (name !== current) stopCamera();
      if (name !== current && views[name]) { views[name].classList.remove("view-in"); void views[name].offsetWidth; views[name].classList.add("view-in"); }
      current = name;
      if (window.matchMedia && window.matchMedia("(pointer: fine)").matches) { var el = st.active ? $("code-item") : $("code-card"); if (el && !views.done.hidden === false) el.focus(); }
    }
    function say(text, kind) {
      var el = $("msg"); if (!el) return;
      el.textContent = text; el.className = "flash " + (kind || "ok"); el.hidden = !text;
      clearTimeout(msgTimer);
      if (text) msgTimer = setTimeout(function () { if (el) el.hidden = true; }, kind === "error" ? 6000 : 2500);
    }
    function beep(ok) {
      try {
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        var o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = ok ? 1100 : 260; g.gain.value = 0.08; o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + (ok ? 0.08 : 0.25));
      } catch (e) { /* ไม่มีเสียงก็ไม่เป็นไร */ }
      if (navigator.vibrate) navigator.vibrate(ok ? 40 : [80, 60, 80]);
    }
    function reset(msg) { st = { active: false, token: "", name: "", code: "", cart: [], pre: null, photo: null }; newPhoto = null; render(); if (msg) say(msg, "error"); }

    function ph(name, big, img) { return pic(img, name, big ? "thumb-lg" : "thumb"); }
    function showLast(name, img) {
      var box = $("last");
      if (!name) { box.hidden = true; box.innerHTML = ""; return; }
      box.innerHTML = ph(name, true, img) + '<div><div class="last-t">เพิ่มแล้ว</div><strong>' + esc(name) + "</strong></div>"; box.hidden = false;
      box.classList.remove("pulse"); void box.offsetWidth; box.classList.add("pulse");
    }

    function render() {
      if (!st.active) {
        showLast(null);
        var pre = st.pre;
        if (pre && pre.mode === "new") { $("new-code").textContent = pre.code; show("nw"); setTimeout(function () { $("new-name").focus(); }, 50); return; }
        if (pre) {
          var k = pre.mode === "setpin" ? "reg" : "pin";
          $(k + "-name").textContent = "รหัส " + pre.code;
          $(k + "-sub").textContent = k === "reg" ? "ยังไม่เคยตั้ง PIN" : "ยืนยันตัวตนด้วย PIN";
          $(k + "-av").textContent = pre.code.charAt(0);
          show(k);
          var f = $(k === "reg" ? "reg-pin" : "pin-input"); f.value = ""; if (k === "reg") $("reg-pin2").value = "";
          setTimeout(function () { f.focus(); }, 50); return;
        }
        show("card"); return;
      }
      $("who-name").textContent = st.name; $("who-sub").textContent = st.code; $("who-av").innerHTML = avatar(st.photo, st.name); $("selfie-t").textContent = st.photo ? "รูปของฉัน:" : "ยังไม่มีรูป เพิ่มรูปของฉัน:";
      var body = $("cart-body"); body.innerHTML = "";
      st.cart.forEach(function (it, i) {
        var li = document.createElement("li"); if (it.code === justAdded) li.className = "pop-in";
        li.innerHTML = ph(it.name, false, it.image) + '<div class="cart-n"><strong>' + esc(it.name) + "</strong><code>" + esc(it.code) + '</code></div><div class="cart-q">' +
          '<button type="button" class="btn sm" data-q="' + i + '" data-d="-1" title="ลดจำนวน" aria-label="ลดจำนวน">−</button><span class="qty">' + it.qty + '</span>' +
          '<button type="button" class="btn sm" data-q="' + i + '" data-d="1" title="เพิ่มจำนวน" aria-label="เพิ่มจำนวน">+</button>' +
          '<button type="button" class="btn sm del" data-q="' + i + '" data-d="0" title="เอาออก" aria-label="เอาออก">ลบ</button></div>';
        body.appendChild(li);
      });
      var n = total();
      $("cart-empty").hidden = n > 0; body.hidden = n === 0;
      $("cart-count").textContent = n ? n + " ชิ้น" : ""; $("bar-total").textContent = n + " ชิ้น"; $("btn-confirm").disabled = n === 0;
      show("cart");
    }

    function handleCode(raw) {
      var code = (raw || "").trim();
      if (!code || busy) return;
      busy = true;
      var p;
      if (!st.active) {
        p = rpc("rpc_identify", { p_code: code }).then(function (r) {
          if (r.status === "invalid") { beep(false); say("รหัสไม่ถูกต้อง (ใช้ตัวอักษร ตัวเลข และ - ยาว 3-40 ตัว)", "error"); return; }
          if (r.status === "material") { beep(false); say("นี่คือรหัสวัสดุ กรุณาสแกนบัตรนักศึกษาก่อน", "error"); return; }
          beep(true); st.pre = { mode: r.status, code: r.code || code.toUpperCase() }; render();
        });
      } else {
        p = rpc("rpc_get_material", { p_token: st.token, p_code: code }).then(function (r) {
          if (!r.ok) { beep(false); if (/หมดเวลา/.test(r.error)) return reset(r.error); say(r.error, "error"); return; }
          if (r.avail < 1) { beep(false); say("“" + r.name + "” ไม่มีของว่างตอนนี้", "error"); return; }
          var ex = st.cart.filter(function (x) { return x.code === r.code; })[0];
          if (ex) { if (ex.qty >= r.avail) { beep(false); say("“" + r.name + "” เหลือว่างแค่ " + r.avail + " ชิ้น", "error"); return; } ex.qty++; ex.avail = r.avail; }
          else st.cart.push({ code: r.code, name: r.name, avail: r.avail, qty: 1, image: r.image });
          beep(true); justAdded = r.code; render(); justAdded = ""; showLast(r.name, r.image);
        });
      }
      p.catch(function (e) { say(e.message, "error"); }).then(function () { busy = false; });
    }

    function enter(r) {
      if (!r.ok) { beep(false); say(r.error, "error"); return; }
      beep(true); st.active = true; st.token = r.token; st.name = r.name; st.photo = r.photo || null; st.code = st.pre.code; st.pre = null; st.cart = []; render();
    }
    function submit(fn, afterErr) {
      if (busy) return; busy = true;
      fn().then(enter, function (e) { say(e.message, "error"); }).then(function () { busy = false; });
    }

    // กล้อง
    function onCameraCode(code) {
      var now = Date.now(), same = code === lastCode && now - lastSeen < 900;
      lastSeen = now; if (same) return; lastCode = code; handleCode(code);
    }
    function camLabel() { return st.active ? "เปิดกล้องสแกนของ" : "เปิดกล้องสแกนบัตร"; }
    function startCamera() {
      var video = st.active ? $("cam-item") : $("cam-card"), box = video.parentElement; box.hidden = false;
      Promise.resolve(window.Code128Scanner.start(video, onCameraCode, function (m) { say(m, "error"); box.hidden = true; })).then(function (ok) {
        cameraOn = !!ok; each("[data-camera]", function (b) { b.textContent = ok ? "ปิดกล้อง" : camLabel(); }); if (!ok) box.hidden = true;
      });
    }
    function stopCamera() {
      if (window.Code128Scanner) window.Code128Scanner.stop();
      cameraOn = false; lastCode = "";
      each(".vf", function (v) { v.hidden = true; }); each("[data-camera]", function (b) { b.textContent = camLabel(); });
    }

    root.addEventListener("click", function (e) {
      var t = e.target;
      if (t.closest("[data-camera]")) { cameraOn ? stopCamera() : startCamera(); return; }
      if (t.dataset && t.dataset.q !== undefined) {
        var it = st.cart[+t.dataset.q], d = +t.dataset.d; if (!it) return;
        if (d === 0) st.cart.splice(+t.dataset.q, 1);
        else if (d > 0 && it.qty >= it.avail) { beep(false); say("เหลือว่างแค่ " + it.avail + " ชิ้น", "error"); return; }
        else { it.qty += d; if (it.qty < 1) st.cart.splice(+t.dataset.q, 1); }
        render();
      }
    });
    each("[data-photo]", function (inp) {
      inp.addEventListener("change", function () {
        var f = inp.files && inp.files[0]; inp.value = ""; if (!f) return;
        say("กำลังอ่านรูป...", "ok");
        Promise.resolve(window.Code128Scanner.decodeFile(f)).catch(function () { return null; }).then(function (code) {
          if (code) handleCode(code); else say("อ่านบาร์โค้ดจากรูปไม่ได้ ลองถ่ายใหม่ให้ใกล้และคมขึ้น หรือพิมพ์รหัสเอง", "error");
        });
      });
    });
    each("[data-scan-form]", function (f) {
      f.addEventListener("submit", function (e) { e.preventDefault(); var inp = f.querySelector("input[name=code]"), v = inp.value; inp.value = ""; handleCode(v); });
    });
    each(".pin-field", function (el) { el.addEventListener("input", function () { el.value = el.value.replace(/\D/g, ""); }); });
    each("[data-back]", function (b) { b.addEventListener("click", function () { st.pre = null; render(); }); });

    $("form-pin").addEventListener("submit", function (e) {
      e.preventDefault(); var v = $("pin-input").value; $("pin-input").value = "";
      submit(function () { return rpc("rpc_verify_pin", { p_code: st.pre.code, p_pin: v }); });
    });
    $("form-reg").addEventListener("submit", function (e) {
      e.preventDefault(); var a = $("reg-pin").value, b = $("reg-pin2").value;
      if (a !== b) { beep(false); say("PIN สองครั้งไม่ตรงกัน", "error"); return; }
      $("reg-pin").value = ""; $("reg-pin2").value = "";
      submit(function () { return rpc("rpc_set_pin", { p_code: st.pre.code, p_pin: a }); });
    });
    $("form-new").addEventListener("submit", function (e) {
      e.preventDefault(); var a = $("new-pin").value, b = $("new-pin2").value;
      if (a !== b) { beep(false); say("PIN สองครั้งไม่ตรงกัน", "error"); return; }
      var name = $("new-name").value, grp = $("new-group").value; $("new-pin").value = ""; $("new-pin2").value = "";
      submit(function () { return rpc("rpc_register", { p_code: st.pre.code, p_name: name, p_group: grp, p_pin: a, p_photo: newPhoto }); });
    });
    each("[data-newphoto]", function (inp) { inp.addEventListener("change", function () {
      var f = this.files && this.files[0]; this.value = ""; if (!f) return;
      crop(f, 360, true).then(function (d) { newPhoto = d; $("new-prev").innerHTML = '<img src="' + d + '" alt="">'; }, function (e) { say(e.message, "error"); });
    }); });
    each("[data-myphoto]", function (inp) { inp.addEventListener("change", function () {
      var f = this.files && this.files[0]; this.value = ""; if (!f) return;
      crop(f, 360, true).then(function (d) { return rpc("rpc_set_photo", { p_token: st.token, p_photo: d }).then(function (r) { if (!r.ok) throw new Error(r.error); st.photo = d; render(); say("บันทึกรูปแล้ว", "ok"); $("who-av").classList.remove("swap"); void $("who-av").offsetWidth; $("who-av").classList.add("swap"); }); }, function (e) { throw e; }).catch(function (e) { say(e.message, "error"); });
    }); });
    $("btn-cancel").addEventListener("click", function () { reset(); say("ยกเลิกแล้ว", "ok"); });
    $("btn-confirm").addEventListener("click", function () {
      var btn = this; btn.disabled = true;
      rpc("rpc_borrow", { p_token: st.token, p_items: st.cart.map(function (c) { return { code: c.code, qty: c.qty }; }) }).then(function (r) {
        if (r.ok) {
          $("done-name").textContent = st.name; $("done-code").textContent = r.id; $("done-due").textContent = fmtDate(r.due); $("done-days").textContent = LOAN_DAYS;
          $("done-items").innerHTML = (r.items || []).map(function (i) { return esc(i.name) + " × " + i.qty; }).join("<br>");
          st = { active: false, token: "", name: "", code: "", cart: [], pre: null, photo: null }; show("done"); beep(true);
          clearTimeout(doneTimer); doneTimer = setTimeout(function () { if (alive) render(); }, 20000); return;
        }
        beep(false); if (/หมดเวลา/.test(r.error)) return reset(r.error);
        say(r.error || "ยืนยันไม่สำเร็จ", "error"); btn.disabled = false;
      }, function (e) { say(e.message, "error"); btn.disabled = false; });
    });
    $("btn-new").addEventListener("click", function () { clearTimeout(doneTimer); render(); });
    render();
  }

  /* =====================================================================
     เข้าสู่ระบบผู้ดูแล
     ===================================================================== */
  function login(target) {
    document.body.className = "auth-body";
    root.innerHTML = '<div class="auth"><section class="auth-brand"><span class="mark lg" aria-hidden="true"></span><h1>ระบบยืม-คืนวัสดุ</h1><p>แผนกวิชาเทคโนโลยีคอมพิวเตอร์</p>' +
      "<ul><li>สแกนบาร์โค้ดยืมของได้ในไม่กี่วินาที</li><li>รู้ทุกเมื่อว่าของอยู่กับใคร และต้องคืนวันไหน</li><li>สต็อกตรงกับของจริงเสมอ</li></ul></section>" +
      '<section class="auth-form"><form id="lf" autocomplete="on"><h2>เข้าสู่ระบบ</h2><p class="note">สำหรับผู้ดูแลระบบ นักศึกษาไม่ต้องเข้าสู่ระบบ <a href="#/">ไปหน้ายืมของ</a></p><div id="le"></div>' +
      '<label for="em">อีเมล</label><input id="em" type="email" required autofocus autocomplete="username" autocapitalize="none">' +
      '<label for="pw">รหัสผ่าน</label><input id="pw" type="password" required autocomplete="current-password"><button type="submit" class="primary">เข้าสู่ระบบ</button></form></section></div>';
    $("lf").onsubmit = function (e) {
      e.preventDefault();
      var email = $("em").value.trim();
      fetch(CFG.url.replace(/\/$/, "") + "/auth/v1/token?grant_type=password", { method: "POST", headers: { "apikey": CFG.anonKey, "Content-Type": "application/json" }, body: JSON.stringify({ email: email, password: $("pw").value }) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok || !j.access_token) throw new Error("อีเมลหรือรหัสผ่านไม่ถูกต้อง"); return j; }); })
        .then(function (j) { setAdmin({ token: j.access_token, email: email, exp: Date.now() + (j.expires_in || 3600) * 1000 - 30000 }); location.hash = target && target.indexOf("#/admin") === 0 ? target : "#/admin"; route(); },
          function (x) { $("le").innerHTML = '<div class="flash error" role="alert">' + esc(x.message || "เชื่อมต่อไม่ได้") + "</div>"; });
    };
  }

  /* =====================================================================
     หลังบ้านผู้ดูแล (เมนูข้างแบบเดียวกับระบบเดิม)
     ===================================================================== */
  var MENU = [
    ["", "home", "ภาพรวม", null], ["วัสดุ", null, null, "คลังวัสดุ"], ["materials", "box", "วัสดุ", null],
    ["ยืม-คืน", null, null, "ยืม-คืน"], ["staff", "return", "รับคืนของ", null], ["loans", "list", "รายการยืม", null],
    ["ผู้ใช้", null, null, "ผู้ใช้และข้อมูล"], ["users", "users", "ผู้ใช้", null], ["history", "clock", "ประวัติ", null]
  ];
  function adminPage(page) {
    var adm = getAdmin();
    document.body.className = "shell-body";
    var nav = MENU.map(function (m) {
      if (m[3]) return '<div class="grp">' + m[3] + "</div>";
      return '<a href="#/admin' + (m[0] ? "/" + m[0] : "") + '" class="' + (m[0] === page ? "on" : "") + '">' + ico(m[1]) + "<span>" + m[2] + "</span></a>";
    }).join("");
    root.innerHTML = '<div class="shell"><aside class="side" id="side"><a class="side-brand" href="#/admin"><span class="mark" aria-hidden="true"></span><span>ระบบยืม-คืนวัสดุ<small>แผนกคอมพิวเตอร์</small></span></a>' +
      '<nav class="side-nav" aria-label="เมนูหลัก">' + nav + '<div class="grp">หน้านักศึกษา</div><a href="#/" target="_blank" rel="noopener">' + ico("box") + "<span>เปิดหน้ายืมของ</span></a></nav>" +
      '<div class="side-user"><div class="avatar" aria-hidden="true">' + esc((adm.email || "A").charAt(0).toUpperCase()) + '</div><div class="who-meta"><strong>' + esc(adm.email) + "</strong><small>ผู้ดูแลระบบ</small></div>" +
      '<button class="icon-btn" id="logout" type="button" title="ออกจากระบบ" aria-label="ออกจากระบบ">' + ico("logout") + "</button></div></aside>" +
      '<div class="side-scrim" data-menu-close></div><div class="main"><header class="mbar"><button type="button" class="icon-btn" data-menu-open aria-label="เปิดเมนู">' + ico("menu") + '</button><strong>ระบบยืม-คืนวัสดุ</strong></header><main class="page" id="page"><div class="empty">กำลังโหลด…</div></main></div></div>';
    $("logout").onclick = function () { setAdmin(null); location.hash = "#/"; route(); };
    root.onclick = function (e) {
      if (e.target.closest("[data-menu-open]")) document.body.classList.add("menu-open");
      if (e.target.closest("[data-menu-close]") || e.target.closest(".side-nav a")) document.body.classList.remove("menu-open");
    };
    var P = $("page");
    var data = {}, students = null, flash = "", flashKind = "ok", q = "", status = "";
    function fl() { var h = flash ? '<div class="flash ' + flashKind + '" role="alert">' + esc(flash) + "</div>" : ""; flash = ""; return h; }
    function fail(e) { if (!getAdmin()) return login("#/admin"); P.innerHTML = '<div class="flash error">' + esc(e.message) + '</div><p><button class="btn" id="re">ลองใหม่</button></p>'; $("re").onclick = load; }
    function load() {
      P.innerHTML = '<div class="empty">กำลังโหลด…</div>';
      var need = [get("materials?select=*&order=code"), get("loans?select=*,loan_items(*)&order=borrowed_at.desc&limit=300")];
      need.push(rpc("admin_list_students", {}, true));
      if (page === "history") need.push(get("audit_log?select=*&order=at.desc&limit=300"));
      Promise.all(need).then(function (r) { data.mats = r[0]; data.loans = r[1]; if (r[2]) students = r[2]; data.audit = r[3] || []; draw(); }, fail);
    }
    function isLate(l) { return l.status === "open" && new Date(l.due_at).getTime() < Date.now(); }
    function stat(label, v, tone, icon) { return '<div class="stat ' + (tone || "") + '"><span class="stat-ico">' + ico(icon) + '</span><div><div class="stat-v">' + v + '</div><div class="stat-l">' + label + "</div></div></div>"; }
    function action(fn, okMsg) { return function (x) { flash = okMsg; flashKind = "ok"; return fn; }; }
    function run(p, okMsg) { p.then(function () { flash = okMsg; flashKind = "ok"; load(); }, function (e) { flash = e.message; flashKind = "error"; load(); }); }

    function draw() {
      var m = data.mats, l = data.loans, open = l.filter(function (x) { return x.status === "open"; }), late = open.filter(isLate);
      var h = "", mm = {}, sm = {};
      m.forEach(function (x) { mm[x.code] = x; }); (students || []).forEach(function (x) { sm[x.code] = x; });
      if (page === "") {
        var tot = 0, av = 0, bo = 0, da = 0; m.forEach(function (x) { tot += x.total; av += x.avail; bo += x.borrowed; da += x.damaged; });
        var cats = {}; m.forEach(function (x) { var c = cats[x.category] = cats[x.category] || { name: x.category, total: 0, avail: 0, out: 0, dmg: 0 }; c.total += x.total; c.avail += x.avail; c.out += x.borrowed; c.dmg += x.damaged; });
        var catHtml = Object.keys(cats).map(function (k) {
          var c = cats[k]; if (!c.total) return "";
          return '<div class="bar-row"><div class="bar-l">' + esc(c.name) + "<span>" + c.avail + "/" + c.total + '</span></div><div class="bar" role="img" aria-label="' + esc(c.name) + '"><i class="k-ok" style="width:' + (c.avail * 100 / c.total).toFixed(1) + '%"></i><i class="k-out" style="width:' + (c.out * 100 / c.total).toFixed(1) + '%"></i><i class="k-bad" style="width:' + (c.dmg * 100 / c.total).toFixed(1) + '%"></i></div></div>';
        }).join("") || '<div class="empty"><strong>ยังไม่มีวัสดุในคลัง</strong><p>เพิ่มวัสดุได้ที่เมนู วัสดุ</p><a class="btn primary" href="#/admin/materials">เพิ่มวัสดุ</a></div>';
        var recent = l.slice(0, 6).map(function (r) {
          var n = (r.loan_items || []).reduce(function (a, i) { return a + i.qty; }, 0);
          return '<div class="feed"><span class="feed-dot ' + (r.status === "open" ? "borrowed" : "returned") + '"></span>' + pic((sm[r.student_code] || {}).photo, r.student_name) + '<div><strong>' + esc(r.student_name) + '</strong><div class="note">' + n + " ชิ้น · <code>" + esc(r.id) + '</code></div></div><span class="note">' + esc(fmt(r.borrowed_at)) + "</span></div>";
        }).join("") || '<div class="empty"><strong>ยังไม่มีรายการยืม</strong><p>รายการจะแสดงที่นี่เมื่อนักศึกษาเริ่มยืม</p><a class="btn" href="#/" target="_blank">เปิดหน้ายืม</a></div>';
        var low = m.filter(function (x) { return x.avail <= 2 && x.total > 0; });
        var lowHtml = low.length ? '<table class="tbl"><tbody>' + low.map(function (x) { return '<tr><td><a href="#/admin/materials">' + esc(x.name) + '</a><div class="note"><code>' + esc(x.code) + '</code></div></td><td class="num"><span class="pill ' + (x.avail === 0 ? "bad" : "warn") + '">เหลือ ' + x.avail + "/" + x.total + "</span></td></tr>"; }).join("") + "</tbody></table>" : '<p class="note">ไม่มีวัสดุใกล้หมด</p>';
        var lateHtml = late.length ? '<table class="tbl"><tbody>' + late.map(function (o) { return "<tr><td><strong>" + esc(o.student_name) + '</strong><div class="note"><code>' + esc(o.id) + '</code></div></td><td class="num"><span class="pill bad">กำหนด ' + esc(fmtDate(o.due_at)) + "</span></td></tr>"; }).join("") + "</tbody></table>" : '<p class="note">ไม่มีรายการเกินกำหนด</p>';
        h = fl() + '<div class="pagehead"><div><h1>ภาพรวม</h1><p class="sub">' + m.length + " รายการวัสดุ · นักศึกษา " + (students ? students.length : 0) + ' คน</p></div><div class="row"><a class="btn" href="#/admin/staff">รับคืนของ</a><a class="btn primary" href="#/admin/materials">จัดการวัสดุ</a></div></div>' +
          '<div class="stats">' + stat("วัสดุทั้งหมด (ชิ้น)", tot, "", "box") + stat("พร้อมยืม", av, "good", "check") + stat("ถูกยืมอยู่", bo, "info", "return") + stat("ชำรุด", da, da ? "bad" : "", "wrench") + stat("เกินกำหนดคืน", late.length, late.length ? "bad" : "", "alert") + stat("ยังไม่คืน (รายการ)", open.length, "", "clock") + "</div>" +
          '<div class="cols"><section class="card"><div class="card-h"><h2>สต็อกแยกตามหมวดหมู่</h2><span class="legend"><i class="k-ok"></i>พร้อมยืม <i class="k-out"></i>ถูกยืม <i class="k-bad"></i>ชำรุด</span></div>' + catHtml + '</section><section class="card"><div class="card-h"><h2>ยืมล่าสุด</h2><a href="#/admin/loans">ดูทั้งหมด</a></div>' + recent + "</section></div>" +
          '<div class="cols"><section class="card"><div class="card-h"><h2>วัสดุใกล้หมด</h2><span class="note">เหลือไม่เกิน 2 ชิ้น</span></div>' + lowHtml + '</section><section class="card"><div class="card-h"><h2>เกินกำหนดคืน</h2><a href="#/admin/staff">ไปหน้ารับคืน</a></div>' + lateHtml + "</section></div>";
      } else if (page === "materials") {
        var rows = m.filter(function (x) { return !q || (x.name + " " + x.code + " " + x.category).toLowerCase().indexOf(q.toLowerCase()) >= 0; });
        var catList = Object.keys(m.reduce(function (a, x) { a[x.category] = 1; return a; }, {}));
        h = fl() + '<div class="head"><h1>วัสดุ</h1></div>' +
          '<details class="card" ' + (m.length ? "" : "open") + '><summary><strong>+ เพิ่มวัสดุใหม่</strong></summary><form id="addm" class="grid2"><label>ชื่อวัสดุ <input id="mn" maxlength="200" required></label><label>หมวดหมู่ <input id="mc" list="cats" maxlength="60" placeholder="เช่น อุปกรณ์เครือข่าย"></label><datalist id="cats">' + catList.map(function (c) { return '<option value="' + esc(c) + '">'; }).join("") + '</datalist><label>จำนวนเริ่มต้น <input id="mq" type="number" min="1" max="9999" value="1"></label><label>รูปวัสดุ (ไม่บังคับ) <input id="mimg" type="file" accept="image/*"></label><div class="span2"><button class="btn primary" type="submit">เพิ่มวัสดุ</button></div></form><p class="note">ระบบสร้างรหัสบาร์โค้ด MAT-xxxx ให้อัตโนมัติ</p></details>' +
          '<form id="mf" class="filters"><input id="mq2" value="' + esc(q) + '" placeholder="ค้นหาชื่อ รหัส หมวดหมู่" maxlength="100"><button class="btn" type="submit">ค้นหา</button></form>' +
          '<div class="tablewrap"><table class="tbl"><thead><tr><th><input type="checkbox" id="selall" aria-label="เลือกทั้งหมด"></th><th>บาร์โค้ด</th><th colspan="2">วัสดุ</th><th>รหัส</th><th>หมวดหมู่</th><th class="num">พร้อมยืม</th><th class="num">ถูกยืม</th><th class="num">ชำรุด</th><th></th></tr></thead><tbody>' +
          (rows.map(function (x) { return '<tr><td><input type="checkbox" class="pick" value="' + esc(x.code) + '" aria-label="เลือก ' + esc(x.name) + '"></td><td class="barsvg">' + code128svg(x.code, 50) + '</td><td class="thumbcell">' + pic(x.image, x.name) + "</td><td>" + esc(x.name) + '<div><label class="btn sm" style="margin-top:4px">' + (x.image ? "เปลี่ยนรูป" : "เพิ่มรูป") + '<input type="file" accept="image/*" data-mimg="' + esc(x.code) + '" hidden></label></div></td><td><code>' + esc(x.code) + "</code></td><td>" + esc(x.category) + '</td><td class="num">' + x.avail + "/" + x.total + '</td><td class="num">' + x.borrowed + '</td><td class="num">' + x.damaged + '</td><td><button class="btn sm" type="button" data-edit="' + esc(x.code) + '">แก้ไข/ลบ</button></td></tr>'; }).join("") || '<tr><td colspan="10" class="note">ยังไม่มีวัสดุ</td></tr>') + "</tbody></table></div>" +
          '<p><button class="btn" id="printbc" type="button">พิมพ์บาร์โค้ดที่เลือก</button></p><p class="note">ติ๊กวัสดุที่ต้องการ แล้วกดพิมพ์ เพื่อพิมพ์สติกเกอร์บาร์โค้ดไปแปะบนของ</p>';
      } else if (page === "staff") {
        var list = open.filter(function (x) { return !q || (x.student_name + " " + x.student_code + " " + x.id).toLowerCase().indexOf(q.toLowerCase()) >= 0; });
        h = fl() + '<div class="pagehead"><div><h1>รับคืนของ</h1><p class="sub">ค้นหาชื่อหรือเลขที่รายการ แล้วตรวจของทีละชิ้น</p></div></div>' +
          '<form id="sf" class="filters"><input id="sq" value="' + esc(q) + '" placeholder="พิมพ์ชื่อ รหัสนักศึกษา เลขที่รายการ" maxlength="100" style="min-width:260px"><button class="btn primary" type="submit">ค้นหา</button>' + (q ? '<button class="btn" type="button" id="sclr">ล้าง</button>' : "") + "</form>" +
          (list.map(function (x) {
            return '<form class="card retf" data-loan="' + esc(x.id) + '" style="margin-bottom:14px"><div class="row" style="align-items:center;gap:12px">' + pic((sm[x.student_code] || {}).photo, x.student_name, "thumb") + '<h2>' + esc(x.student_name) + ' <span class="note">' + esc(x.student_code) + '</span></h2></div><p class="note"><code>' + esc(x.id) + "</code> ยืมเมื่อ " + esc(fmt(x.borrowed_at)) + " · กำหนดคืน " + esc(fmtDate(x.due_at)) + (isLate(x) ? ' <span class="pill bad">เกินกำหนด</span>' : "") + "</p>" +
              '<div class="tablewrap"><table class="tbl"><thead><tr><th>ของ</th><th class="num">จำนวน</th><th>สภาพตอนคืน</th><th>หมายเหตุ (จำเป็นถ้าชำรุด/สูญหาย)</th></tr></thead><tbody>' +
              (x.loan_items || []).map(function (i) { return '<tr><td class="itemcell">' + pic((mm[i.material_code] || {}).image, i.material_name) + "<span>" + esc(i.material_name) + " <code>" + esc(i.material_code) + '</code></span></td><td class="num">' + i.qty + '</td><td><select data-item="' + i.id + '"><option value="ปกติ">สภาพดี</option><option value="ชำรุด">ชำรุด</option><option value="สูญหาย">สูญหาย</option></select></td><td><input data-note="' + i.id + '" maxlength="200" placeholder="เช่น หน้าจอแตก"></td></tr>'; }).join("") +
              '</tbody></table></div><div class="row" style="margin-top:10px"><button class="btn primary" type="submit">บันทึกรับคืน</button></div></form>';
          }).join("") || '<p class="note">' + (q ? "ไม่พบรายการค้างคืนที่ตรงกับคำค้น" : "ไม่มีรายการค้างคืน") + "</p>") +
          '<p class="note">ของที่เลือก "ชำรุด" จะไม่กลับไปเป็นพร้อมยืม "สูญหาย" จะถูกหักออกจากจำนวนรวม</p>';
      } else if (page === "loans") {
        var ll = l.filter(function (x) { return !status || x.status === status; });
        h = fl() + "<h1>รายการยืม</h1>" + '<form id="lf2" class="filters"><select id="ls"><option value="">ทุกสถานะ</option><option value="open"' + (status === "open" ? " selected" : "") + '>กำลังยืม</option><option value="returned"' + (status === "returned" ? " selected" : "") + '>คืนครบแล้ว</option></select><button class="btn" type="submit">กรอง</button></form>' +
          '<div class="tablewrap"><table class="tbl"><thead><tr><th>เลขที่</th><th>ผู้ยืม</th><th>ของที่ยืม</th><th>ยืมเมื่อ</th><th>กำหนดคืน</th><th>สถานะ</th></tr></thead><tbody>' +
          (ll.map(function (r) {
            return "<tr><td><code>" + esc(r.id) + "</code></td><td class=\"itemcell\">" + pic((sm[r.student_code] || {}).photo, r.student_name) + "<span>" + esc(r.student_name) + '<div class="note">' + esc(r.student_code) + "</div></span></td><td>" +
              (r.loan_items || []).map(function (i) { return '<div class="itemcell">' + pic((mm[i.material_code] || {}).image, i.material_name) + "<span>" + esc(i.material_name) + " × " + i.qty + (i.condition && i.condition !== "ปกติ" ? " (" + esc(i.condition) + ")" : "") + (i.return_note ? '<div class="note">' + esc(i.return_note) + "</div>" : "") + "</span></div>"; }).join("") + (r.returned_at ? '<div class="note" style="margin-top:6px"><strong>คืน ' + esc(fmt(r.returned_at)) + "</strong></div>" : "") +
              "</td><td>" + esc(fmt(r.borrowed_at)) + "</td><td>" + esc(fmtDate(r.due_at)) + (isLate(r) ? ' <span class="pill bad">เกินกำหนด</span>' : "") + '</td><td><span class="pill ' + (r.status === "open" ? "info" : "ok") + '">' + (r.status === "open" ? "กำลังยืม" : "คืนครบแล้ว") + "</span></td></tr>";
          }).join("") || '<tr><td colspan="6" class="note">ยังไม่มีรายการยืม</td></tr>') + '</tbody></table></div><p class="note">แสดง 300 รายการล่าสุด</p>';
      } else if (page === "history") {
        var KINDS = { borrow: "loan", "return": "loan", register: "user", set_pin: "user", reset_pin: "user", student_photo: "user", add_material: "stock", update_material: "stock", delete_material: "stock", material_image: "stock" };
        var who = function (a) { return sm[a.actor] ? esc(sm[a.actor].name) : '<span class="pill info">ผู้ดูแล</span> ' + esc(a.actor && a.actor.indexOf("@") > 0 ? a.actor : ""); };
        var txt = function (a) {
          var d = a.detail || "", i = d.indexOf(": "), nm = function (c) { return sm[c] ? esc(sm[c].name) + " (" + esc(c) + ")" : esc(c); };
          switch (a.action) {
            case "borrow": return who(a) + " ยืมของ <code>" + esc(i > 0 ? d.slice(0, i) : d) + "</code>" + (i > 0 ? '<div class="note">' + esc(d.slice(i + 2)) + "</div>" : "");
            case "return": return who(a) + " รับคืนรายการ <code>" + esc(d) + "</code>";
            case "register": return who(a) + " สมัครใช้งานครั้งแรก";
            case "set_pin": return who(a) + " ตั้ง PIN ใหม่";
            case "reset_pin": return who(a) + " รีเซ็ต PIN ของ " + nm(d);
            case "student_photo": return who(a) + " เปลี่ยนรูปของ " + nm(d);
            case "add_material": return who(a) + " เพิ่มวัสดุ <strong>" + esc(d) + "</strong>";
            case "update_material": return who(a) + " แก้ไขวัสดุ <strong>" + esc(d) + "</strong>";
            case "delete_material": return who(a) + " ลบวัสดุ <strong>" + esc(d) + "</strong>";
            case "material_image": return who(a) + " เปลี่ยนรูปวัสดุ <code>" + esc(d) + "</code>";
            default: return who(a) + " " + esc(a.action) + " " + esc(d);
          }
        };
        var au = (data.audit || []).filter(function (a) { return !status || KINDS[a.action] === status; }), lastDay = "", rowsH = "";
        au.forEach(function (a) {
          var day = new Date(a.at).toLocaleDateString("th-TH", { dateStyle: "full" });
          if (day !== lastDay) { rowsH += '<h3 style="margin:18px 0 4px">' + esc(day) + "</h3>"; lastDay = day; }
          rowsH += '<div class="feed"><span class="feed-dot ' + (a.action === "borrow" ? "borrowed" : a.action === "return" ? "returned" : "other") + '"></span><div>' + txt(a) + '</div><span class="note">' + esc(new Date(a.at).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })) + " น.</span></div>";
        });
        h = fl() + '<div class="pagehead"><div><h1>ประวัติการใช้งาน</h1><p class="sub">ใครยืม ใครคืน และผู้ดูแลเพิ่ม/แก้ไข/ลบอะไรไปบ้าง (300 รายการล่าสุด)</p></div></div>' +
          '<form id="hf" class="filters"><select id="hs"><option value="">ทั้งหมด</option><option value="loan"' + (status === "loan" ? " selected" : "") + '>ยืม-คืน</option><option value="stock"' + (status === "stock" ? " selected" : "") + '>วัสดุ (เพิ่ม/แก้ไข/ลบ/รูป)</option><option value="user"' + (status === "user" ? " selected" : "") + '>ผู้ใช้ (สมัคร/PIN/รูป)</option></select><button class="btn" type="submit">กรอง</button></form>' +
          '<section class="card">' + (rowsH || '<div class="empty"><strong>ยังไม่มีประวัติ</strong></div>') + "</section>";
      } else if (page === "users") {
        var us = (students || []).filter(function (s) { return !q || (s.code + " " + s.name + " " + (s.grp || "")).toLowerCase().indexOf(q.toLowerCase()) >= 0; });
        h = fl() + "<h1>ผู้ใช้</h1><p class=\"note\">นักศึกษาสมัครเองได้ที่หน้ายืมของ (สแกนบัตรครั้งแรก) ผู้ดูแลรีเซ็ต PIN ให้ได้ ดู PIN ไม่ได้</p>" +
          '<form id="uf" class="filters"><input id="uq" value="' + esc(q) + '" placeholder="ค้นหาชื่อ รหัส ห้อง" maxlength="100"><button class="btn" type="submit">ค้นหา</button></form>' +
          '<div class="tablewrap"><table class="tbl"><thead><tr><th>รูป</th><th>ชื่อ</th><th>รหัส</th><th>ห้อง/กลุ่ม</th><th>PIN</th><th></th></tr></thead><tbody>' +
          (us.map(function (s) { return '<tr><td class="thumbcell">' + pic(s.photo, s.name) + "</td><td>" + esc(s.name) + "</td><td>" + esc(s.code) + "</td><td>" + esc(s.grp || "") + "</td><td>" + (s.locked ? '<span class="pill bad">ถูกล็อก</span>' : s.pin_set ? "ตั้งแล้ว" : "ยังไม่ตั้ง") + '</td><td><label class="btn sm">' + (s.photo ? "เปลี่ยนรูป" : "เพิ่มรูป") + '<input type="file" accept="image/*" data-sphoto="' + esc(s.code) + '" hidden></label> <button class="btn sm" data-reset="' + esc(s.code) + '" type="button">รีเซ็ต PIN</button></td></tr>'; }).join("") || '<tr><td colspan="6" class="note">ยังไม่มีผู้ใช้</td></tr>') + "</tbody></table></div>";
      }
      P.innerHTML = h; P.classList.remove("page-in"); void P.offsetWidth; P.classList.add("page-in"); bind();
    }

    function editForm(code) {
      var x = data.mats.filter(function (y) { return y.code === code; })[0], min = x.borrowed + x.damaged;
      P.innerHTML = '<div class="card"><h2>แก้ไขวัสดุ <code>' + esc(code) + '</code></h2><form id="ef" class="grid2"><label>ชื่อวัสดุ <input id="en" maxlength="200" required value="' + esc(x.name) + '"></label><label>หมวดหมู่ <input id="ec" maxlength="60" value="' + esc(x.category) + '"></label>' +
        '<label>จำนวนรวม (ไม่ต่ำกว่า ' + min + ' = ยืมอยู่ ' + x.borrowed + ' + ชำรุด ' + x.damaged + ') <input id="et" type="number" min="' + min + '" max="100000" value="' + x.total + '"></label>' +
        '<div class="span2 row"><button class="btn primary" type="submit">บันทึก</button><button class="btn" type="button" id="ecancel">ยกเลิก</button><button class="btn" type="button" id="edel" style="margin-left:auto;color:#b3261e">ลบวัสดุนี้</button></div></form>' +
        '<p class="note">ซื้อของเพิ่ม: เพิ่มจำนวนรวมได้เลย ของที่ว่างจะเพิ่มตาม · ลบได้เฉพาะวัสดุที่ไม่เคยถูกยืม ถ้าเคยยืมแล้วให้แก้จำนวนรวมเป็น 0 แทน (เก็บประวัติไว้)</p></div>';
      $("ecancel").onclick = draw;
      $("ef").onsubmit = function (e) { e.preventDefault(); run(rpc("admin_update_material", { p_code: code, p_name: $("en").value, p_category: $("ec").value, p_total: +$("et").value }, true), "แก้ไขวัสดุแล้ว"); };
      $("edel").onclick = function () { if (confirm("ลบ “" + x.name + "” ออกจากระบบ? ย้อนกลับไม่ได้")) run(rpc("admin_delete_material", { p_code: code }, true), "ลบวัสดุแล้ว"); };
    }
    function bind() {
      var f;
      if ((f = $("addm"))) f.onsubmit = function (e) {
        e.preventDefault();
        var file = $("mimg").files && $("mimg").files[0];
        var go = function (img) { run(rpc("admin_add_material", { p_name: $("mn").value, p_qty: +$("mq").value, p_category: $("mc").value, p_image: img }, true), "เพิ่มวัสดุแล้ว"); };
        if (file) crop(file, 640, false).then(go, function (er) { flash = er.message; flashKind = "error"; draw(); }); else go(null);
      };
      each("[data-mimg]", function (inp) { inp.onchange = function () { var fl2 = inp.files[0]; if (!fl2) return; crop(fl2, 640, false).then(function (d) { run(rpc("admin_set_material_image", { p_code: inp.dataset.mimg, p_image: d }, true), "บันทึกรูปวัสดุแล้ว"); }, function (er) { flash = er.message; flashKind = "error"; draw(); }); }; });
      each("[data-sphoto]", function (inp) { inp.onchange = function () { var fl2 = inp.files[0]; if (!fl2) return; crop(fl2, 360, true).then(function (d) { run(rpc("admin_set_student_photo", { p_code: inp.dataset.sphoto, p_photo: d }, true), "บันทึกรูปแล้ว"); }, function (er) { flash = er.message; flashKind = "error"; draw(); }); }; });
      if ((f = $("mf"))) f.onsubmit = function (e) { e.preventDefault(); q = $("mq2").value; draw(); };
      if ((f = $("sf"))) f.onsubmit = function (e) { e.preventDefault(); q = $("sq").value; draw(); };
      if ((f = $("sclr"))) f.onclick = function () { q = ""; draw(); };
      if ((f = $("uf"))) f.onsubmit = function (e) { e.preventDefault(); q = $("uq").value; draw(); };
      if ((f = $("hf"))) f.onsubmit = function (e) { e.preventDefault(); status = $("hs").value; draw(); };
      if ((f = $("lf2"))) f.onsubmit = function (e) { e.preventDefault(); status = $("ls").value; draw(); };
      if ((f = $("selall"))) f.onchange = function () { each(".pick", function (c) { c.checked = f.checked; }); };
      if ((f = $("printbc"))) f.onclick = function () {
        var picks = []; each(".pick", function (c) { if (c.checked) picks.push(c.value); });
        if (!picks.length) { flash = "ติ๊กเลือกวัสดุที่ต้องการพิมพ์ก่อน"; flashKind = "error"; return draw(); }
        var w = window.open("", "_blank"); if (!w) { flash = "เบราว์เซอร์บล็อกหน้าต่างพิมพ์ ให้อนุญาต pop-up"; flashKind = "error"; return draw(); }
        var cells = picks.map(function (code) { var x = data.mats.filter(function (y) { return y.code === code; })[0]; return '<div class="lb">' + code128svg(code, 60) + "<b>" + esc(code) + "</b><span>" + esc(x ? x.name : "") + "</span></div>"; }).join("");
        w.document.write('<!doctype html><meta charset="utf-8"><title>พิมพ์บาร์โค้ด</title><style>body{margin:12mm;font-family:Tahoma,sans-serif}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:6mm}.lb{border:1px dashed #999;padding:3mm;text-align:center;break-inside:avoid}.lb svg{width:100%;height:16mm}.lb b{display:block;font-size:12pt}.lb span{font-size:9pt;color:#333}</style><div class="g">' + cells + "</div><script>setTimeout(function(){print()},300)<\/script>");
        w.document.close();
      };
      each("[data-edit]", function (b) { b.onclick = function () { editForm(b.dataset.edit); }; });
      each("[data-reset]", function (b) { b.onclick = function () { if (!confirm("รีเซ็ต PIN ของ " + b.dataset.reset + " ? นักศึกษาจะต้องตั้ง PIN ใหม่")) return; students = null; run(rpc("admin_reset_pin", { p_code: b.dataset.reset }, true), "รีเซ็ต PIN แล้ว"); }; });
      each(".retf", function (form) {
        form.onsubmit = function (e) {
          e.preventDefault();
          var id = form.dataset.loan, conds = []; var missing = false;
          each("select[data-item]", function (s) { var nt = form.querySelector('input[data-note="' + s.dataset.item + '"]').value.trim(); if (s.value !== "ปกติ" && !nt) missing = true; conds.push({ id: +s.dataset.item, condition: s.value, note: nt }); }, form);
          if (missing) { alert("ถ้าเลือกชำรุดหรือสูญหาย ต้องใส่หมายเหตุด้วย"); return; }
          var bad = conds.filter(function (c) { return c.condition !== "ปกติ"; }).length;
          if (bad && !confirm("มี " + bad + " รายการที่ไม่ใช่สภาพดี ยืนยันบันทึก?")) return;
          run(rpc("admin_return", { p_loan: id, p_conditions: conds }, true), "บันทึกรับคืน " + id + " แล้ว");
        };
      });
    }
    load();
  }

  route();
})();
