/* <haircut-360>: a head that turns, made of pictures. No dependencies.
   Usage: <haircut-360 cut="taper" beard="italian" base="./img" backdrop="./img/fondo.webp"></haircut-360>
   beard and backdrop are optional. The beard goes over the haircut, and behind it at the nape.
   Mouse and touch: drag sideways (vertical swipes keep scrolling the page). Keys: left and right.
   Files: {base}/{cut or beard}/{lg|sm}/side/NN.webp, where NN * 7.5 is the angle in degrees
   (0 = front, 90 = character's left, 180 = nape). */
(function () {
  "use strict";

  var COUNT = 48;
  var LAYERS = ["cut", "beard"];
  var START = 37.5; /* the hair and the beard are both visible */
  var NAPE = 21; /* from this frame, and to the same one on the other side, only the edges of the beard are visible */
  var PARALLEL = 6;
  var DRAG = 300; /* degrees for a drag as long as the head is wide */
  var ROUND = 2800; /* ms of a whole turn by itself */
  var REST = 100; /* ms without moving after which letting go does not spin the head */

  /* The frame on screen first, and then coarse to fine: a full, rough turn works long before
     every frame arrives. */
  function loadOrder(start) {
    var seen = {}, order = [start];
    seen[start] = true;
    for (var step = 8; step >= 1; step /= 2) {
      for (var i = 0; i < COUNT; i += step) {
        if (!seen[i]) { seen[i] = true; order.push(i); }
      }
    }
    return order;
  }

  class Haircut360 extends HTMLElement {
    static get observedAttributes() { return ["cut", "beard", "backdrop"]; }

    constructor() {
      super();
      this.angle = START;
      this.goal = null; /* the angle that it turns to by itself */
      this.speed = 0; /* keeps turning a little after a drag */
      this.dragged = null; /* where the pointer is during a drag */
      this.movedAt = 0; /* when the pointer last moved */
      this.touched = false;
      this.swing = null; /* when the first turn by itself started */
      this.round = null; /* when a whole turn started, and from which angle */
      this.shown = {}; /* the frames on the screen, for each layer */
      this.latest = {}; /* the last ones asked for, which replace them when the first arrives */
      var root = this.attachShadow({ mode: "open" });
      root.innerHTML =
        "<style>:host{position:relative;display:block;aspect-ratio:1;overflow:hidden;touch-action:pan-y;cursor:grab;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;background:center/cover no-repeat}" +
        ":host(:active){cursor:grabbing}" +
        "canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:bottom}</style><canvas></canvas>";
      this.canvas = root.querySelector("canvas");
      this.ctx = this.canvas.getContext("2d");
      this.tick = this.tick.bind(this);
      this.bind();
    }

    connectedCallback() {
      var self = this;
      this.calm = matchMedia("(prefers-reduced-motion: reduce)");
      if (!this.hasAttribute("tabindex")) this.tabIndex = 0;
      if (!this.hasAttribute("role")) this.setAttribute("role", "img");
      /* Nothing is downloaded or animated until the viewer is near the viewport. */
      this.observer = new IntersectionObserver(function (entries) {
        self.visible = entries[entries.length - 1].isIntersecting;
        if (!self.visible) return;
        LAYERS.forEach(self.load, self);
        if (self.running) return;
        self.running = true;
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
      this.latest[name] = null;
      if (!this.visible) return;
      this.touch();
      this.load(name);
      /* A beard is not visible from behind. */
      var side = ((this.angle % 360) + 360) % 360;
      if (name === "beard" && after && side > 75 && side < 285) {
        this.goal = this.angle - side + (side < 180 ? START : 360 - START);
      }
    }

    /* ----- loading ----- */
    load(layer) {
      var self = this, name = this.getAttribute(layer);
      if (!name) { this.shown[layer] = this.latest[layer] = null; return; }
      if (this.latest[layer]) return;
      var saver = navigator.connection && navigator.connection.saveData;
      var width = Math.min(this.clientWidth, this.clientHeight) * devicePixelRatio;
      var size = saver || width <= 480 ? "sm" : "lg";
      var set = (this.latest[layer] = { frames: new Array(COUNT), left: COUNT });
      var dir = (this.getAttribute("base") || "./img") + "/" + name + "/" + size + "/side/";
      var version = this.getAttribute("version");
      var queue = loadOrder(this.index());

      function next() {
        if (self.latest[layer] !== set || !queue.length) return;
        var n = queue.shift(), img = new Image();
        img.onload = function () {
          /* Decode ahead of time so the first turn never stutters. */
          img.decode().catch(function () {}).then(function () {
            if (self.latest[layer] !== set) return;
            set.frames[n] = img;
            set.left--;
            if (self.shown[layer] !== set) {
              self.shown[layer] = set; /* the previous choice stays until now, so nothing blinks */
              for (var k = 1; k < PARALLEL; k++) next();
            }
            next();
          });
        };
        img.onerror = function () {
          if (self.latest[layer] !== set) return;
          if (self.shown[layer] === set) return next(); /* a missing frame falls back to its neighbour */
          /* Otherwise it would keep showing the previous choice. */
          self.shown[layer] = self.latest[layer] = null;
        };
        img.src = dir + (n < 10 ? "0" : "") + n + ".webp" + (version ? "?v=" + version : "");
      }
      next(); /* the frame on screen first, alone */
    }

    /* ----- drawing ----- */
    index() { return ((Math.round((this.angle * COUNT) / 360) % COUNT) + COUNT) % COUNT; }

    /* The nearest angle that all the layers have, so that the beard is never beside the face. */
    images() {
      if (!this.shown.cut) return []; /* a beard alone would float */
      var self = this, n = this.index(), back = n >= NAPE && n <= COUNT - NAPE;
      var sets = (back ? ["beard", "cut"] : LAYERS).map(function (layer) { return self.shown[layer]; }).filter(Boolean);
      for (var d = 0; d <= COUNT; d++) {
        var at = (n + (d % 2 ? -1 : 1) * Math.ceil(d / 2) + COUNT) % COUNT;
        if (sets.every(function (set) { return set.frames[at]; })) return sets.map(function (set) { return set.frames[at]; });
      }
      return null;
    }

    tick(now) {
      if (!this.visible) { this.running = false; return; }
      this.move(now);
      this.draw();
      requestAnimationFrame(this.tick);
    }

    move(now) {
      if (this.round) {
        if (!this.round.at) this.round.at = now;
        var done = Math.min((now - this.round.at) / ROUND, 1);
        this.angle = this.round.from + (360 * (1 - Math.cos(Math.PI * done))) / 2;
        if (done === 1) this.round = null;
      } else if (this.goal !== null) {
        var left = this.goal - this.angle;
        if (this.calm.matches || Math.abs(left) < 0.5) { this.angle = this.goal; this.goal = null; }
        else this.angle += left * 0.14;
      } else if (this.dragged === null && Math.abs(this.speed) > 0.15) {
        this.angle += this.speed;
        this.speed *= 0.93;
      }
      /* The first time that it is seen, it turns a bit by itself, to show that it can turn. */
      if (this.touched || this.calm.matches || !this.shown.cut || this.shown.cut.left) return;
      if (this.swing === null) {
        var box = this.getBoundingClientRect(), middle = box.top + box.height / 2;
        if (middle > 0 && middle < innerHeight) this.swing = now;
        return;
      }
      var part = (now - this.swing) / 2600;
      if (part < 1) this.angle = START - 55 * Math.sin(part * Math.PI * 2) * (1 - part * 0.3);
      else { this.angle = START; this.touched = true; }
    }

    draw() {
      var images = this.images();
      if (!images) return;
      var key = images.map(function (img) { return img.src; }).join();
      if (key === this.drawn) return;
      this.drawn = key;
      var size = images.reduce(function (most, img) { return Math.max(most, img.naturalWidth); }, 0);
      if (size && this.canvas.width !== size) this.canvas.width = this.canvas.height = size;
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.ctx.imageSmoothingQuality = "high";
      images.forEach(function (img) { this.ctx.drawImage(img, 0, 0, size, size); }, this);
    }

    /* ----- input ----- */
    /* A whole turn. Without movement, each time shows the next side. */
    spin() {
      this.touch();
      if (this.calm.matches) this.angle += 45;
      else this.round = { from: this.angle };
    }

    touch() {
      this.touched = true;
      this.round = null;
      this.goal = null;
      this.speed = 0;
    }

    bind() {
      var self = this;

      this.addEventListener("pointerdown", function (e) {
        if (!e.isPrimary || e.button) return;
        self.touch();
        self.dragged = e.clientX;
        self.setPointerCapture(e.pointerId);
      });

      this.addEventListener("pointermove", function (e) {
        if (self.dragged === null || !e.isPrimary) return;
        var turn = (-DRAG * (e.clientX - self.dragged)) / Math.min(self.clientWidth, self.clientHeight);
        self.angle += turn;
        self.speed = self.calm.matches ? 0 : (self.speed + turn) / 2;
        self.dragged = e.clientX;
        self.movedAt = e.timeStamp;
      });

      function end(e) {
        if (!e.isPrimary || self.dragged === null) return;
        self.dragged = null;
        if (e.timeStamp - self.movedAt > REST) self.speed = 0;
      }
      this.addEventListener("pointerup", end);
      this.addEventListener("pointercancel", end);

      this.addEventListener("keydown", function (e) {
        var dir = e.key === "ArrowLeft" ? 1 : e.key === "ArrowRight" ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        self.touch();
        self.angle += (dir * 360) / COUNT;
      });
    }
  }

  customElements.define("haircut-360", Haircut360);
})();
