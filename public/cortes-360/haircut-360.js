/* <haircut-360> — image sequence that spins with the pointer. No dependencies.
   Usage: <haircut-360 cut="taper" base="./img" backdrop="./img/fondo.webp"></haircut-360>
   backdrop is optional; without it the images keep their transparent background.
   Mouse: moving across the image sweeps one full turn; leaving restores the resting view.
   Touch: drag sideways (vertical swipes keep scrolling the page).
   Files: {base}/{cut}/{lg|sm}/side/NN.webp, where NN * 360 / count is the angle
   in degrees (0 = front, 90 = character's left, 180 = nape). */
(function () {
  "use strict";

  var RINGS = { side: 48 };
  var AUTO_SPEED = 40; /* degrees per second */
  var PARALLEL = 6;
  var MAX_ZOOM = 2.2;

  /* Coarse-to-fine order: a full, rough turn works long before every frame arrives. */
  function loadOrder(count, start) {
    var seen = {}, order = [];
    for (var step = 8; step >= 1; step /= 2) {
      for (var i = 0; i < count; i += step) {
        var n = (start + i) % count;
        if (!seen[n]) { seen[n] = true; order.push(n); }
      }
    }
    return order;
  }

  class Haircut360 extends HTMLElement {
    static get observedAttributes() { return ["cut", "backdrop"]; }

    constructor() {
      super();
      this.angle = this.rest = 90;
      this.ring = "side";
      this.zoom = 1;
      this.sets = {};
      this.busy = false;
      var root = this.attachShadow({ mode: "open" });
      root.innerHTML =
        "<style>:host{display:block;aspect-ratio:1;overflow:hidden;touch-action:pan-y;cursor:pointer;user-select:none;-webkit-user-select:none;background:center/cover no-repeat}" +
        "canvas{display:block;width:100%;height:100%;object-fit:contain;filter:var(--image-filter,none)}</style><canvas></canvas>";
      this.canvas = root.querySelector("canvas");
      this.ctx = this.canvas.getContext("2d");
      this.tick = this.tick.bind(this);
      this.bind();
    }

    connectedCallback() {
      var self = this;
      if (!this.hasAttribute("tabindex")) this.tabIndex = 0;
      if (!this.hasAttribute("role")) this.setAttribute("role", "img");
      /* Nothing is downloaded or animated until the viewer is near the viewport. */
      this.observer = new IntersectionObserver(function (entries) {
        self.visible = entries[entries.length - 1].isIntersecting;
        if (!self.visible) return;
        self.load();
        if (self.running) return;
        self.running = true;
        self.last = performance.now();
        requestAnimationFrame(self.tick);
      }, { rootMargin: "200px" });
      this.observer.observe(this);
    }

    disconnectedCallback() {
      this.observer.disconnect();
      this.visible = false;
    }

    attributeChangedCallback(name, before, after) {
      if (before === after) return;
      if (name === "backdrop") {
        this.style.backgroundImage = after ? 'url("' + after + '")' : "";
        return;
      }
      this.sets = {}; /* drop decoded frames of the previous cut; the HTTP cache keeps the files */
      if (this.visible) this.load();
    }

    /* ----- public API ----- */
    show(angle, ring) {
      this.ring = RINGS[ring] ? ring : "side";
      this.angle = this.rest = angle;
      this.setZoom(1);
      if (this.visible) this.load();
    }

    reload() { this.sets = {}; this.load(); }

    setZoom(z) {
      this.zoom = Math.min(MAX_ZOOM, Math.max(1, z));
      this.canvas.style.transform = this.zoom === 1 ? "" : "scale(" + this.zoom + ")";
    }

    /* ----- loading ----- */
    load() {
      var self = this, cut = this.getAttribute("cut"), ring = this.ring;
      if (!cut) return;
      if (this.sets[ring]) {
        if (this.sets[ring].ready) this.emit("ready");
        return;
      }
      var count = RINGS[ring];
      var saver = navigator.connection && navigator.connection.saveData;
      var size = saver || this.clientWidth * devicePixelRatio <= 480 ? "sm" : "lg";
      var set = (this.sets[ring] = { frames: new Array(count), ready: false });
      var dir = (this.getAttribute("base") || "./img") + "/" + cut + "/" + size + "/" + ring + "/";
      var version = this.getAttribute("version");
      var queue = loadOrder(count, this.index(count));

      function next() {
        if (self.sets[ring] !== set || !queue.length) return;
        var n = queue.shift(), img = new Image();
        img.onload = function () {
          /* Decode ahead of time so the first turn never stutters. */
          img.decode().catch(function () {}).then(function () {
            if (self.sets[ring] !== set) return;
            set.frames[n] = img;
            if (!set.ready) {
              set.ready = true;
              self.emit("ready");
              for (var k = 1; k < PARALLEL; k++) next();
            }
            next();
          });
        };
        img.onerror = function () {
          if (self.sets[ring] !== set) return;
          if (set.ready) return next(); /* a missing frame falls back to its neighbour */
          delete self.sets[ring];
          /* Otherwise it would keep showing the previous cut. */
          self.drawn = null;
          self.ctx.clearRect(0, 0, self.canvas.width, self.canvas.height);
          self.emit("fail");
        };
        img.src = dir + (n < 10 ? "0" : "") + n + ".webp" + (version ? "?v=" + version : "");
      }
      next(); /* the frame on screen first, alone */
    }

    emit(type) { this.dispatchEvent(new CustomEvent(type, { detail: { cut: this.getAttribute("cut") } })); }

    /* ----- drawing ----- */
    index(count) { return ((Math.round((this.angle * count) / 360) % count) + count) % count; }

    tick(now) {
      if (!this.visible) { this.running = false; return; }
      if (this.hasAttribute("auto-rotate") && !this.busy) this.angle -= AUTO_SPEED * Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.draw();
      requestAnimationFrame(this.tick);
    }

    draw() {
      var set = this.sets[this.ring];
      if (!set) return;
      var count = RINGS[this.ring], n = this.index(count), img;
      for (var d = 0; d <= count / 2 && !img; d++) img = set.frames[(n + d) % count] || set.frames[(n - d + count) % count];
      if (!img || img === this.drawn) return;
      this.drawn = img;
      if (this.canvas.width !== img.naturalWidth) this.canvas.width = this.canvas.height = img.naturalWidth;
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.ctx.drawImage(img, 0, 0);
    }

    /* ----- input ----- */
    bind() {
      var self = this, touchX = null;

      this.addEventListener("pointerdown", function (e) {
        if (e.pointerType === "mouse" || !e.isPrimary) return;
        touchX = e.clientX;
        self.busy = true;
        self.setPointerCapture(e.pointerId);
      });

      this.addEventListener("pointermove", function (e) {
        var box = self.getBoundingClientRect(), side = Math.min(box.width, box.height);
        if (e.pointerType === "mouse") {
          /* Centre = front; the face turns toward the cursor, edges show the nape. */
          self.busy = true;
          self.angle = (-360 * (e.clientX - box.left - box.width / 2)) / side;
        } else if (touchX !== null && e.isPrimary) {
          self.angle -= (360 * (e.clientX - touchX)) / side;
          touchX = e.clientX;
        }
      });

      function touchEnd(e) {
        if (e.pointerType === "mouse" || !e.isPrimary) return;
        touchX = null;
        self.busy = false;
      }
      this.addEventListener("pointerup", touchEnd);
      this.addEventListener("pointercancel", touchEnd);

      this.addEventListener("pointerleave", function (e) {
        if (e.pointerType !== "mouse") return;
        self.busy = false;
        self.angle = self.rest;
        self.setZoom(1);
      });

      this.addEventListener("keydown", function (e) {
        var dir = e.key === "ArrowLeft" ? 1 : e.key === "ArrowRight" ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        self.angle += (dir * 360) / RINGS[self.ring];
      });

      /* Opt-in: on a normal page the wheel must keep scrolling. */
      this.addEventListener("wheel", function (e) {
        if (!self.hasAttribute("wheel-zoom")) return;
        e.preventDefault();
        self.setZoom(self.zoom * Math.exp(-e.deltaY * 0.0015));
      }, { passive: false });
    }
  }

  customElements.define("haircut-360", Haircut360);
})();
