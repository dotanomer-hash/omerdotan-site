/* A clip on a product page starts only when the visitor REACHES it:
   - the scroll brings at least 55% of it on screen, or
   - the mouse is over it.
   It pauses again when neither is true. The poster holds the frame until then.

   While the mouse is on the bottom strip of a clip it shows the browser's standard timeline
   (pause, seek, restart, full screen). The timeline is hidden when the mouse leaves the strip. A clip the
   visitor paused stays paused until they press play.

   Other scripts on these pages also call play() (suite-morph.js lazyVideo at 300px, the
   iOS touch kick on the tours page). So the rule is enforced on the "play" event itself:
   whatever starts a clip, it is paused straight back unless it is reached.

   Left alone: a clip that carries controls in the page, a hidden clip, a clip with its own
   play button (.oyl-clip) - the Family Creator film and its picture viewer run their own rules. */
(function () {
  var vids = [].slice.call(document.querySelectorAll("video"));
  if (!vids.length || !("IntersectionObserver" in window)) return;

  var STRIP = 84;   /* px at the bottom of a clip where the timeline lives */
  vids.forEach(function (v) { v._hadControls = v.controls; });
  function own(v) { return v._hadControls || v.hidden || !!v.closest(".oyl-clip"); }
  function reached(v) { return v._inView || v._hover; }
  function play(v) {
    if (!v.paused) return;
    var p = v.play(); if (p && p.catch) p.catch(function () {});
  }
  function stop(v) { if (v.paused) return; v._byUs = true; v.pause(); }
  function settle(v) {
    if (own(v)) return;
    if (reached(v)) { if (!v._userPaused) play(v); } else stop(v);
  }

  var io = new IntersectionObserver(function (ents) {
    ents.forEach(function (en) {
      en.target._inView = en.isIntersecting && en.intersectionRatio >= 0.55;
      settle(en.target);
    });
  }, { threshold: [0, 0.55] });

  vids.forEach(function (v) {
    if (own(v)) return;
    v.removeAttribute("autoplay");
    v.autoplay = false;
    stop(v);
    v.addEventListener("play", function () {
      v._userPaused = false;
      if (!own(v) && !reached(v)) stop(v);
    });
    /* a pause this script did not make, while the timeline shows = the visitor pressed pause */
    v.addEventListener("pause", function () {
      if (v._byUs) { v._byUs = false; return; }
      if (v.controls && !v.ended && !v.seeking) v._userPaused = true;
    });
    /* the mouse counts on the clip's own frame: the suite window, a figure, or the clip.
       The clip plays while the mouse is anywhere on it. The timeline shows only while the
       mouse is on the bottom strip, where the timeline sits. */
    var box = v.closest("a.win, figure, .card, .oyl-walk__win") || v;
    /* A clip inside a <button> (the Viewer tiles): the browser's timeline cannot be dragged
       there. So the clip is lifted out, to sit right after the button, and lets every press
       fall through to the button - except while the timeline shows. */
    var btn = v.closest("button");
    if (btn) { btn.parentNode.insertBefore(v, btn.nextSibling); v.style.pointerEvents = "none"; }
    var wrap = v.closest("a");                  /* a clip inside a link */
    function onStrip(e) { var r = v.getBoundingClientRect(); return e.clientY > r.bottom - STRIP && e.clientY <= r.bottom; }
    function bar(on) {
      if (v.controls === on) return;
      v.controls = on;
      if (btn) { v.style.zIndex = on ? "5" : ""; v.style.pointerEvents = on ? "auto" : "none"; }   /* above the tile's shade and label */
    }
    box.addEventListener("mouseenter", function () { if (own(v)) return; v._hover = true; settle(v); });
    box.addEventListener("mousemove", function (e) { if (own(v)) return; v._hover = true; bar(onStrip(e)); });
    box.addEventListener("mouseleave", function () {
      if (own(v) || document.fullscreenElement === v) return;
      v._hover = false; bar(false); settle(v);
    });
    /* a press on the timeline must not open the link behind the clip */
    if (wrap) v.addEventListener("click", function (e) {
      if (v.controls && onStrip(e)) { e.preventDefault(); e.stopPropagation(); }
    });
    io.observe(v);
  });
})();
