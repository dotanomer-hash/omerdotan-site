/* A clip on a product page starts only when the visitor REACHES it:
   - the scroll brings at least 55% of it on screen, or
   - the mouse is over it.
   It pauses again when neither is true. The poster holds the frame until then.

   Other scripts on these pages also call play() (suite-morph.js lazyVideo at 300px, the
   iOS touch kick on the tours page). So the rule is enforced on the "play" event itself:
   whatever starts a clip, it is paused straight back unless it is reached.

   Left alone: a clip with controls or the hidden attribute (the Family Creator film and
   its picture viewer run their own rules). */
(function () {
  var vids = [].slice.call(document.querySelectorAll("video"));
  if (!vids.length || !("IntersectionObserver" in window)) return;

  function own(v) { return v.controls || v.hidden || !!v.closest(".oyl-clip"); }
  function reached(v) { return v._inView || v._hover; }
  function play(v) {
    if (!v.paused) return;
    var p = v.play(); if (p && p.catch) p.catch(function () {});
  }
  function settle(v) {
    if (own(v)) return;
    if (reached(v)) play(v); else if (!v.paused) v.pause();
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
    if (!v.paused) v.pause();
    v.addEventListener("play", function () { if (!own(v) && !reached(v)) v.pause(); });
    /* the mouse counts on the clip's own frame: the suite window, a figure, or the clip */
    var box = v.closest("a.win, figure, .card") || v;
    box.addEventListener("mouseenter", function () { v._hover = true; settle(v); });
    box.addEventListener("mouseleave", function () { v._hover = false; settle(v); });
    io.observe(v);
  });
})();
