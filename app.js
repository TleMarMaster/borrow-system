(function () {
  "use strict";
  var CFG = window.BW_CONFIG || {};
  var app = document.getElementById("app"), nav = document.getElementById("nav");
  var ADMIN_KEY = "bw-admin-session";

  /* ---------- ตัวช่วย ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function fmt(d) { try { return new Date(d).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" }); } catch (e) { return d; } }
  function fmtDate(d) { try { return new Date(d).toLocaleDateString("th-TH", { dateStyle: "medium" }); } catch (e) { return d; } }
  function getAdmin() { try { var s = JSON.parse(sessionStorage.getItem(ADMIN_KEY) || "null"); return s && s.exp > Date.now() ? s : null; } catch (e) { return null; } }
  function setAdmin(s) { try { s ? sessionStorage.setItem(ADMIN_KEY, JSON.stringify(s)) : sessionStorage.removeItem(ADMIN_KEY); } catch (e) { /* ไม่เป็นไร */ } }
  function configured() { return CFG.url && CFG.anonKey; }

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

  /* ---------- Code 128 (ชุด B) ---------- */
  var PAT = ["212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313", "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412", "211214", "211232", "2331112"];
  function code128svg(text, h) {
    var vals = [104], sum = 104, i, v;
    for (i = 0; i < text.length; i++) {
      v = text.charCodeAt(i) - 32;
      if (v < 0 || v > 95) v = 0;
      vals.push(v); sum += v * (i + 1);
    }
    vals.push(sum % 103); vals.push(106);
    var x = 10, bars = "", p, k, w;
    vals.forEach(function (val) {
      p = PAT[val];
      for (k = 0; k < p.length; k++) {
        w = +p[k];
        if (k % 2 === 0) bars += '<rect x="' + x + '" y="0" width="' + w + '" height="' + h + '"/>';
        x += w;
      }
    });
    x += 10;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + x + " " + h + '" role="img" aria-label="บาร์โค้ด ' + esc(text) + '" preserveAspectRatio="none"><rect width="' + x + '" height="' + h + '" fill="#fff"/><g fill="#000">' + bars + "</g></svg>";
  }

  /* ---------- เส้นทาง ---------- */
  function renderNav() {
    var a = getAdmin();
    nav.innerHTML = '<a href="#/borrow">ยืมวัสดุ</a><a href="#/admin">' + (a ? "ผู้ดูแล" : "เข้าสู่ระบบผู้ดูแล") + "</a>" + (a ? '<button class="linkbtn" id="logout" style="color:#d3dee7">ออกจากระบบ</button>' : "");
    var lo = document.getElementById("logout");
    if (lo) lo.onclick = function () { setAdmin(null); location.hash = "#/"; route(); };
  }
  function route() {
    window.Code128Scanner.stop();
    renderNav();
    var h = location.hash || "#/";
    if (!configured()) return setup();
    if (h.indexOf("#/borrow") === 0) return student();
    if (h.indexOf("#/admin") === 0) return admin();
    if (h.indexOf("#/about") === 0) return about();
    home();
  }
  window.addEventListener("hashchange", route);

  function setup() {
    app.innerHTML = '<div class="panel"><h1>ยังไม่ได้ตั้งค่าฐานข้อมูล</h1><p>เปิดไฟล์ <code>docs/config.js</code> แล้วใส่ Project URL และ anon key จาก Supabase ตามขั้นตอนใน README</p></div>';
  }
  function about() {
    app.innerHTML = '<div class="panel"><h1>เกี่ยวกับระบบ</h1><p>ระบบยืม-คืนวัสดุของแผนกวิชาเทคโนโลยีคอมพิวเตอร์ เก็บข้อมูลกลางบนฐานข้อมูลออนไลน์ ผู้ยืมและผู้ดูแลเห็นข้อมูลชุดเดียวกัน</p><p class="note">PIN ของนักศึกษาถูกเข้ารหัสในฐานข้อมูล ผู้ดูแลมองไม่เห็น แต่รีเซ็ตให้ได้</p></div>';
  }
  function home() {
    app.innerHTML = '<h1>ระบบยืม-คืนวัสดุ</h1><p class="note">แผนกวิชาเทคโนโลยีคอมพิวเตอร์ วิทยาลัยเทคนิคกันทรารมย์</p>' +
      '<div class="grid2"><a class="choice" href="#/borrow"><h2>ยืมวัสดุ</h2><p>สแกนหรือพิมพ์รหัสนักศึกษา แล้วสแกนวัสดุที่ต้องการ</p></a>' +
      '<a class="choice" href="#/admin"><h2>ผู้ดูแล</h2><p>ดูสต็อก รับคืน จัดการ PIN (ต้องล็อกอิน)</p></a></div>';
  }

  /* ---------- ฝั่งนักศึกษา ---------- */
  function student() {
    var st = { step: "id", code: "", token: "", name: "", cart: [], err: "", msg: "", result: null, busy: false, reg: { name: "", grp: "" }, scan: false };
    function set(o) { for (var k in o) st[k] = o[k]; draw(); }
    function fail(e) { set({ busy: false, err: e.message || String(e) }); }
    function scanBox(onCode) {
      return '<div class="camwrap" id="cam" hidden><video id="vid" playsinline muted></video></div><p><button class="btn sm" id="camBtn" type="button">เปิดกล้องสแกน</button></p>';
    }
    function bindScan(onCode) {
      var b = document.getElementById("camBtn"), box = document.getElementById("cam"), vid = document.getElementById("vid");
      if (!b) return;
      b.onclick = function () {
        if (!box.hidden) { window.Code128Scanner.stop(); box.hidden = true; b.textContent = "เปิดกล้องสแกน"; return; }
        box.hidden = false; b.textContent = "ปิดกล้อง";
        window.Code128Scanner.start(vid, function (v) { box.hidden = true; onCode(v); }, function (m) { box.hidden = true; b.textContent = "เปิดกล้องสแกน"; set({ err: m }); });
      };
    }
    function bad() { return st.err ? '<div class="err" role="alert">' + esc(st.err) + "</div>" : ""; }

    function draw() {
      var h = "";
      if (st.step === "id") {
        h = '<div class="panel"><h1>ยืมวัสดุ</h1><p class="note">สแกนบัตร หรือพิมพ์รหัสนักศึกษา</p>' + bad() +
          '<form id="f" class="row"><input id="code" autocomplete="off" autocapitalize="characters" placeholder="รหัสนักศึกษา" value="' + esc(st.code) + '" autofocus><button class="btn primary" ' + (st.busy ? "disabled" : "") + ">ถัดไป</button></form>" + scanBox() + "</div>";
      } else if (st.step === "pin" || st.step === "setpin") {
        h = '<div class="panel"><h1>' + (st.step === "pin" ? "ใส่ PIN" : "ตั้ง PIN ครั้งแรก") + '</h1><p class="note">รหัส <code>' + esc(st.code) + "</code>" + (st.step === "setpin" ? " · ตั้ง PIN 4-8 หลัก ใช้ยืนยันตัวตนทุกครั้ง" : "") + "</p>" + bad() +
          '<form id="f"><input id="pin" class="pinin" type="password" inputmode="numeric" autocomplete="off" maxlength="8" aria-label="PIN" autofocus><p><button class="btn primary" ' + (st.busy ? "disabled" : "") + '>ยืนยัน</button> <button class="btn" type="button" id="back">กลับ</button></p></form></div>';
      } else if (st.step === "reg") {
        h = '<div class="panel"><h1>ลงทะเบียนครั้งแรก</h1><p class="note">ไม่พบรหัส <code>' + esc(st.code) + "</code> กรอกข้อมูลเพื่อลงทะเบียน</p>" + bad() +
          '<form id="f"><label for="rn">ชื่อ-นามสกุล</label><input id="rn" maxlength="80" value="' + esc(st.reg.name) + '"><label for="rg">กลุ่มเรียน/ห้อง</label><input id="rg" maxlength="30" value="' + esc(st.reg.grp) + '"><label for="rp">ตั้ง PIN 4-8 หลัก</label><input id="rp" class="pinin" type="password" inputmode="numeric" maxlength="8" autocomplete="off"><p><button class="btn primary" ' + (st.busy ? "disabled" : "") + '>ลงทะเบียน</button> <button class="btn" type="button" id="back">กลับ</button></p></form></div>';
      } else if (st.step === "cart") {
        h = '<div class="panel"><h2>สวัสดี ' + esc(st.name) + '</h2><p class="note">สแกนหรือพิมพ์รหัสวัสดุ (เช่น MAT-0001)</p>' + bad() +
          '<form id="f" class="row"><input id="mat" autocomplete="off" autocapitalize="characters" placeholder="รหัสวัสดุ" autofocus><button class="btn" ' + (st.busy ? "disabled" : "") + ">เพิ่ม</button></form>" + scanBox() + "</div>" +
          '<div class="panel"><h2>รายการที่จะยืม</h2>' + (st.cart.length ? st.cart.map(function (c, i) {
            return '<div class="item-line"><span>' + esc(c.name) + ' <code>' + esc(c.code) + '</code><br><span class="note">ว่าง ' + c.avail + ' ชิ้น</span></span><span class="qty"><button class="btn sm" data-d="-1" data-i="' + i + '" aria-label="ลด">−</button><b>' + c.qty + '</b><button class="btn sm" data-d="1" data-i="' + i + '" aria-label="เพิ่ม">+</button><button class="btn sm" data-x="' + i + '">ลบ</button></span></div>';
          }).join("") : '<div class="empty">ยังไม่มีรายการ</div>') +
          '<p><button class="btn primary big" id="go" ' + (st.cart.length && !st.busy ? "" : "disabled") + ">ยืนยันการยืม</button></p></div>";
      } else if (st.step === "done") {
        var r = st.result;
        h = '<div class="panel center"><h1>ยืมสำเร็จ</h1><p>เลขที่ <code class="big">' + esc(r.id) + "</code></p><ul style='text-align:left;display:inline-block'>" + (r.items || []).map(function (i) { return "<li>" + esc(i.name) + " × " + i.qty + "</li>"; }).join("") + "</ul><p>กำหนดคืน <b>" + esc(fmtDate(r.due)) + '</b></p><p class="note">เก็บเลขที่นี้ไว้แสดงเมื่อนำมาคืน</p><p><a class="btn primary" href="#/borrow" id="again">ยืมเพิ่ม</a></p></div>';
      }
      app.innerHTML = h;
      bind();
    }

    function bind() {
      var f = document.getElementById("f");
      var back = document.getElementById("back");
      if (back) back.onclick = function () { set({ step: "id", err: "" }); };
      if (st.step === "id") {
        f.onsubmit = function (e) { e.preventDefault(); ident(document.getElementById("code").value); };
        bindScan(ident);
      } else if (st.step === "pin") {
        f.onsubmit = function (e) { e.preventDefault(); if (st.busy) return; st.busy = true; rpc("rpc_verify_pin", { p_code: st.code, p_pin: document.getElementById("pin").value }).then(enter, fail); };
      } else if (st.step === "setpin") {
        f.onsubmit = function (e) { e.preventDefault(); if (st.busy) return; st.busy = true; rpc("rpc_set_pin", { p_code: st.code, p_pin: document.getElementById("pin").value }).then(enter, fail); };
      } else if (st.step === "reg") {
        f.onsubmit = function (e) {
          e.preventDefault(); if (st.busy) return;
          st.reg = { name: document.getElementById("rn").value, grp: document.getElementById("rg").value }; st.busy = true;
          rpc("rpc_register", { p_code: st.code, p_name: st.reg.name, p_group: st.reg.grp, p_pin: document.getElementById("rp").value }).then(enter, fail);
        };
      } else if (st.step === "cart") {
        f.onsubmit = function (e) { e.preventDefault(); addMat(document.getElementById("mat").value); };
        bindScan(addMat);
        Array.prototype.forEach.call(app.querySelectorAll("[data-d]"), function (b) {
          b.onclick = function () { var c = st.cart[+b.dataset.i]; c.qty = Math.max(1, Math.min(c.avail, c.qty + +b.dataset.d)); draw(); };
        });
        Array.prototype.forEach.call(app.querySelectorAll("[data-x]"), function (b) { b.onclick = function () { st.cart.splice(+b.dataset.x, 1); draw(); }; });
        var go = document.getElementById("go");
        if (go) go.onclick = function () {
          st.busy = true; draw();
          rpc("rpc_borrow", { p_token: st.token, p_items: st.cart.map(function (c) { return { code: c.code, qty: c.qty }; }) }).then(function (r) {
            if (!r.ok) return set({ busy: false, err: r.error });
            set({ busy: false, step: "done", result: r, err: "" });
          }, fail);
        };
      } else if (st.step === "done") {
        document.getElementById("again").onclick = function (e) { e.preventDefault(); st = null; student(); };
      }
    }

    function ident(raw) {
      var c = String(raw || "").trim();
      if (!c) return set({ err: "กรุณาใส่รหัส" });
      st.busy = true; st.code = c; st.err = "";
      rpc("rpc_identify", { p_code: c }).then(function (r) {
        st.busy = false;
        if (r.status === "invalid") return set({ err: "รหัสไม่ถูกต้อง (ใช้ตัวอักษร ตัวเลข และ - ความยาว 3-40)" });
        if (r.status === "material") return set({ err: "นี่คือรหัสวัสดุ กรุณาสแกนรหัสนักศึกษาก่อน" });
        set({ step: r.status === "new" ? "reg" : r.status, code: r.code || c.toUpperCase(), err: "" });
      }, fail);
    }
    function enter(r) {
      if (!r.ok) return set({ busy: false, err: r.error });
      set({ busy: false, step: "cart", token: r.token, name: r.name, err: "" });
    }
    function addMat(raw) {
      var c = String(raw || "").trim();
      if (!c) return;
      rpc("rpc_get_material", { p_token: st.token, p_code: c }).then(function (r) {
        if (!r.ok) return set({ err: r.error });
        if (r.avail < 1) return set({ err: "“" + r.name + "” ไม่มีของว่างตอนนี้" });
        var ex = st.cart.filter(function (x) { return x.code === r.code; })[0];
        if (ex) ex.qty = Math.min(r.avail, ex.qty + 1); else st.cart.push({ code: r.code, name: r.name, avail: r.avail, qty: 1 });
        set({ err: "" });
      }, fail);
    }
    draw();
  }

  /* ---------- ฝั่งผู้ดูแล ---------- */
  function admin() {
    if (!getAdmin()) return loginForm();
    var tab = "overview", data = null, students = null, err = "", msg = "";
    function load() {
      app.innerHTML = '<div class="empty">กำลังโหลด…</div>';
      Promise.all([get("materials?select=*&order=code"), get("loans?select=*,loan_items(*)&order=borrowed_at.desc&limit=300")]).then(function (r) {
        data = { mats: r[0], loans: r[1] }; draw();
      }, function (e) {
        if (!getAdmin()) return loginForm(e.message);
        app.innerHTML = '<div class="err">' + esc(e.message) + '</div><p><button class="btn" id="re">ลองใหม่</button></p>'; document.getElementById("re").onclick = load;
      });
    }
    function tabs() {
      return '<p class="row">' + [["overview", "ภาพรวม"], ["materials", "วัสดุ"], ["loans", "การยืม-คืน"], ["users", "ผู้ใช้"]].map(function (t) {
        return '<button class="btn sm' + (tab === t[0] ? " primary" : "") + '" data-t="' + t[0] + '">' + t[1] + "</button>";
      }).join("") + '<button class="btn sm" id="refresh">รีเฟรช</button></p>' + (err ? '<div class="err" role="alert">' + esc(err) + "</div>" : "") + (msg ? '<div class="okmsg">' + esc(msg) + "</div>" : "");
    }
    function draw() {
      var m = data.mats, l = data.loans, open = l.filter(function (x) { return x.status === "open"; }), now = Date.now();
      var late = open.filter(function (x) { return new Date(x.due_at).getTime() < now; });
      var body = "";
      if (tab === "overview") {
        var tot = 0, av = 0, bo = 0, da = 0; m.forEach(function (x) { tot += x.total; av += x.avail; bo += x.borrowed; da += x.damaged; });
        body = '<div class="stats"><div class="stat"><div class="stat-v">' + tot + '</div><div class="stat-l">วัสดุทั้งหมด</div></div><div class="stat good"><div class="stat-v">' + av + '</div><div class="stat-l">ว่าง</div></div><div class="stat info"><div class="stat-v">' + bo + '</div><div class="stat-l">ถูกยืม</div></div><div class="stat bad"><div class="stat-v">' + da + '</div><div class="stat-l">ชำรุด</div></div><div class="stat bad"><div class="stat-v">' + late.length + '</div><div class="stat-l">เกินกำหนดคืน</div></div></div>' +
          '<div class="panel"><h2>ยังไม่คืน (' + open.length + ")</h2>" + loanTable(open, false) + "</div>";
      } else if (tab === "materials") {
        body = '<div class="panel"><h2>เพิ่มวัสดุ</h2><form id="addm" class="row"><input id="mn" placeholder="ชื่อวัสดุ" required><input id="mc" placeholder="หมวด (ไม่บังคับ)"><input id="mq" type="number" min="1" max="9999" value="1" style="width:90px" aria-label="จำนวน"><button class="btn primary">เพิ่ม</button></form></div>' +
          '<div class="panel tablewrap"><table class="tbl"><thead><tr><th>บาร์โค้ด</th><th>รหัส</th><th>ชื่อ</th><th>หมวด</th><th class="num">รวม</th><th class="num">ว่าง</th><th class="num">ยืม</th><th class="num">ชำรุด</th></tr></thead><tbody>' +
          m.map(function (x) { return '<tr><td class="barcell">' + code128svg(x.code, 50) + "</td><td><code>" + esc(x.code) + "</code></td><td>" + esc(x.name) + "</td><td>" + esc(x.category) + '</td><td class="num">' + x.total + '</td><td class="num">' + x.avail + '</td><td class="num">' + x.borrowed + '</td><td class="num">' + x.damaged + "</td></tr>"; }).join("") + '</tbody></table></div><p class="note">กด พิมพ์หน้านี้ (Ctrl+P) เพื่อพิมพ์บาร์โค้ดไปแปะวัสดุ</p>';
      } else if (tab === "loans") {
        body = '<div class="panel">' + loanTable(l, true) + "</div>";
      } else if (tab === "users") {
        if (!students) { body = '<div class="empty">กำลังโหลด…</div>'; admin_students(); }
        else body = '<div class="panel tablewrap"><table class="tbl"><thead><tr><th>รหัส</th><th>ชื่อ</th><th>กลุ่ม</th><th>สถานะ PIN</th><th></th></tr></thead><tbody>' + (students.length ? students.map(function (s) {
          return "<tr><td><code>" + esc(s.code) + "</code></td><td>" + esc(s.name) + "</td><td>" + esc(s.grp || "") + "</td><td>" + (s.locked ? '<span class="pill">ถูกล็อก</span>' : s.pin_set ? "ตั้งแล้ว" : "ยังไม่ตั้ง") + '</td><td><button class="btn sm" data-reset="' + esc(s.code) + '">รีเซ็ต PIN</button></td></tr>';
        }).join("") : '<tr><td colspan="5" class="empty">ยังไม่มีผู้ใช้</td></tr>') + "</tbody></table></div>";
      }
      app.innerHTML = "<h1>ผู้ดูแล</h1>" + tabs() + body;
      bind();
    }
    function loanTable(list, all) {
      if (!list.length) return '<div class="empty"><strong>ไม่มีรายการ</strong></div>';
      return '<div class="tablewrap"><table class="tbl"><thead><tr><th>เลขที่</th><th>ผู้ยืม</th><th>รายการ</th><th>ยืมเมื่อ</th><th>กำหนดคืน</th><th>สถานะ</th></tr></thead><tbody>' + list.map(function (x) {
        var items = (x.loan_items || []).map(function (i) { return esc(i.material_name) + " × " + i.qty + (i.condition && i.condition !== "ปกติ" ? " (" + esc(i.condition) + ")" : ""); }).join("<br>");
        var late = x.status === "open" && new Date(x.due_at).getTime() < Date.now();
        var st = x.status === "open" ? (late ? '<span class="pill" style="background:#fbe8e8;color:#a62b2b">เกินกำหนด</span>' : '<span class="pill">ยังไม่คืน</span>') + '<br><button class="btn sm" data-ret="' + esc(x.id) + '">รับคืน</button>' : "คืนแล้ว<br><span class=\"note\">" + esc(fmt(x.returned_at)) + "</span>";
        return "<tr><td><code>" + esc(x.id) + "</code></td><td>" + esc(x.student_name) + '<br><span class="note">' + esc(x.student_code) + "</span></td><td>" + items + "</td><td>" + esc(fmt(x.borrowed_at)) + "</td><td>" + esc(fmtDate(x.due_at)) + "</td><td>" + st + "</td></tr>";
      }).join("") + "</tbody></table></div>";
    }
    function admin_students() {
      rpc("admin_list_students", {}, true).then(function (r) { students = r || []; draw(); }, function (e) { err = e.message; students = []; draw(); });
    }
    function bind() {
      Array.prototype.forEach.call(app.querySelectorAll("[data-t]"), function (b) { b.onclick = function () { tab = b.dataset.t; err = msg = ""; draw(); }; });
      document.getElementById("refresh").onclick = function () { students = null; err = msg = ""; load(); };
      var af = document.getElementById("addm");
      if (af) af.onsubmit = function (e) {
        e.preventDefault();
        rpc("admin_add_material", { p_name: document.getElementById("mn").value, p_qty: +document.getElementById("mq").value, p_category: document.getElementById("mc").value }, true).then(function (r) { msg = "เพิ่มแล้ว รหัส " + r.code; err = ""; load(); }, function (x) { err = x.message; draw(); });
      };
      Array.prototype.forEach.call(app.querySelectorAll("[data-reset]"), function (b) {
        b.onclick = function () {
          if (!confirm("รีเซ็ต PIN ของ " + b.dataset.reset + " ? นักศึกษาจะต้องตั้ง PIN ใหม่")) return;
          rpc("admin_reset_pin", { p_code: b.dataset.reset }, true).then(function () { msg = "รีเซ็ตแล้ว"; err = ""; students = null; draw(); }, function (x) { err = x.message; draw(); });
        };
      });
      Array.prototype.forEach.call(app.querySelectorAll("[data-ret]"), function (b) { b.onclick = function () { returnForm(b.dataset.ret); }; });
    }
    function returnForm(id) {
      var loan = data.loans.filter(function (x) { return x.id === id; })[0];
      app.innerHTML = '<div class="panel"><h1>รับคืน ' + esc(id) + '</h1><p class="note">' + esc(loan.student_name) + ' · เลือกสภาพของแต่ละรายการ</p><form id="rf">' +
        loan.loan_items.map(function (i) { return '<div class="item-line"><span>' + esc(i.material_name) + " × " + i.qty + '</span><select data-id="' + i.id + '" aria-label="สภาพ"><option>ปกติ</option><option>ชำรุด</option><option>สูญหาย</option></select></div>'; }).join("") +
        '<p><button class="btn primary">ยืนยันรับคืน</button> <button class="btn" type="button" id="cancel">ยกเลิก</button></p></form></div>';
      document.getElementById("cancel").onclick = draw;
      document.getElementById("rf").onsubmit = function (e) {
        e.preventDefault();
        var conds = Array.prototype.map.call(app.querySelectorAll("select[data-id]"), function (s) { return { id: +s.dataset.id, condition: s.value }; });
        rpc("admin_return", { p_loan: id, p_conditions: conds }, true).then(function () { msg = "รับคืน " + id + " แล้ว"; err = ""; load(); }, function (x) { err = x.message; load(); });
      };
    }
    load();
  }

  function loginForm(note) {
    app.innerHTML = '<div class="panel" style="max-width:420px;margin:0 auto"><h1>เข้าสู่ระบบผู้ดูแล</h1>' + (note ? '<div class="err" role="alert">' + esc(note) + "</div>" : "") +
      '<form id="lf"><label for="em">อีเมล</label><input id="em" type="email" autocomplete="username" required><label for="pw">รหัสผ่าน</label><input id="pw" type="password" autocomplete="current-password" required><p><button class="btn primary">เข้าสู่ระบบ</button></p></form><div id="le"></div></div>';
    document.getElementById("lf").onsubmit = function (e) {
      e.preventDefault();
      fetch(CFG.url.replace(/\/$/, "") + "/auth/v1/token?grant_type=password", { method: "POST", headers: { "apikey": CFG.anonKey, "Content-Type": "application/json" }, body: JSON.stringify({ email: document.getElementById("em").value, password: document.getElementById("pw").value }) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok || !j.access_token) throw new Error("อีเมลหรือรหัสผ่านไม่ถูกต้อง"); return j; }); })
        .then(function (j) { setAdmin({ token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 - 30000 }); route(); },
          function (x) { document.getElementById("le").innerHTML = '<div class="err" role="alert">' + esc(x.message || "เชื่อมต่อไม่ได้") + "</div>"; });
    };
  }

  route();
})();
