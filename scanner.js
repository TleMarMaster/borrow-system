/* ตัวสแกนบาร์โค้ดด้วยกล้อง: ใช้ BarcodeDetector ของเบราว์เซอร์ถ้ามี
   ถ้าไม่มี (เช่น iPhone) จะโหลดไลบรารี ZXing จาก CDN มาใช้แทน
   ใช้ได้เฉพาะเมื่อเปิดผ่าน HTTPS */
(function () {
  "use strict";
  var ZXING_URL = "https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js";
  var stream = null, timer = null, reader = null, running = false;

  function stop() {
    running = false;
    if (timer) { clearTimeout(timer); timer = null; }
    if (reader) { try { reader.reset(); } catch (e) { /* ไม่เป็นไร */ } reader = null; }
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
  }

  function loadZXing() {
    return new Promise(function (resolve, reject) {
      if (window.ZXing) return resolve(window.ZXing);
      var s = document.createElement("script");
      s.src = ZXING_URL; s.async = true;
      s.onload = function () { window.ZXing ? resolve(window.ZXing) : reject(new Error("zxing")); };
      s.onerror = function () { reject(new Error("zxing")); };
      document.head.appendChild(s);
    });
  }

  function start(video, onCode, onError) {
    stop();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      onError("เบราว์เซอร์นี้เปิดกล้องไม่ได้ (ต้องเปิดผ่าน HTTPS) ให้พิมพ์รหัสแทน");
      return;
    }
    running = true;
    if (window.BarcodeDetector) {
      var det = new window.BarcodeDetector({ formats: ["code_128", "code_39", "ean_13", "qr_code"] });
      navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false }).then(function (s) {
        if (!running) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
        stream = s; video.srcObject = s; video.play();
        (function tick() {
          if (!running) return;
          det.detect(video).then(function (r) {
            if (r && r.length && r[0].rawValue) { var v = r[0].rawValue; stop(); onCode(v); }
            else timer = setTimeout(tick, 150);
          }, function () { timer = setTimeout(tick, 300); });
        })();
      }, function () { running = false; onError("เปิดกล้องไม่ได้ ตรวจสอบว่าอนุญาตให้ใช้กล้องแล้ว หรือพิมพ์รหัสแทน"); });
      return;
    }
    loadZXing().then(function (Z) {
      if (!running) return;
      reader = new Z.BrowserMultiFormatReader();
      reader.decodeFromConstraints({ video: { facingMode: { ideal: "environment" } }, audio: false }, video, function (result) {
        if (result && running) { var v = result.getText(); stop(); onCode(v); }
      }).catch(function () { running = false; onError("เปิดกล้องไม่ได้ ตรวจสอบว่าอนุญาตให้ใช้กล้องแล้ว หรือพิมพ์รหัสแทน"); });
    }, function () { running = false; onError("โหลดตัวสแกนไม่ได้ (ต้องต่ออินเทอร์เน็ต) ให้พิมพ์รหัสแทน"); });
  }

  window.Code128Scanner = { start: start, stop: stop };
})();
