// Ankush Sharma · personal site. Vanilla JS, no dependencies.
(function () {
  "use strict";
  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Email links are assembled here so the addresses are not in the HTML for scrapers.
  document.querySelectorAll(".js-mail").forEach(function (a) {
    var addr = a.dataset.u + "@" + a.dataset.d;
    a.href = "mailto:" + addr;
    if (a.textContent.indexOf("[at]") !== -1) a.textContent = addr;
  });

  // Top bar turns solid after the hero starts scrolling away.
  var bar = document.querySelector(".topbar");
  var onScroll = function () { bar.classList.toggle("is-stuck", window.scrollY > 40); };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Active section in the nav, and reveal-on-scroll.
  if ("IntersectionObserver" in window) {
    var links = {};
    document.querySelectorAll(".nav a").forEach(function (a) { links[a.getAttribute("href").slice(1)] = a; });
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        Object.keys(links).forEach(function (id) { links[id].classList.toggle("is-active", id === e.target.id); });
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    Object.keys(links).forEach(function (id) { var s = document.getElementById(id); if (s) spy.observe(s); });

    var shown = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target, sibs = el.parentElement.querySelectorAll(":scope > .reveal");
        var i = Array.prototype.indexOf.call(sibs, el);
        el.style.transitionDelay = still ? "0s" : Math.min(i, 6) * 70 + "ms";
        el.classList.add("is-in");
        shown.unobserve(el);
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll(".reveal").forEach(function (el) { shown.observe(el); });
  } else {
    document.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("is-in"); });
  }

  // Publications: filter chips + search.
  var list = document.getElementById("pubList");
  var apply = function () {};
  if (list) {
    var chips = document.querySelectorAll(".chip");
    var search = document.getElementById("pubSearch");
    var count = document.getElementById("pubCount");
    var filter = "all";

    apply = function () {
      var items = list.querySelectorAll(".pub");
      var q = (search.value || "").trim().toLowerCase();
      var n = 0;
      items.forEach(function (li) {
        var cats = (li.dataset.cat || "").split(" ");
        var ok = (filter === "all" || cats.indexOf(filter) !== -1) &&
                 (!q || li.textContent.toLowerCase().indexOf(q) !== -1);
        li.hidden = !ok;
        if (ok) n++;
      });
      list.querySelectorAll(".pubyear").forEach(function (g) {
        var v = g.querySelectorAll(".pub:not([hidden])").length;
        g.hidden = !v;
        g.querySelector(".pubyear__label small").textContent = v + (v === 1 ? " paper" : " papers");
      });
      count.textContent = n === items.length ? "// " + items.length + " publications" : "// showing " + n + " of " + items.length;
    };

    chips.forEach(function (c) {
      c.addEventListener("click", function () {
        filter = c.dataset.filter;
        chips.forEach(function (o) { var on = o === c; o.classList.toggle("is-on", on); o.setAttribute("aria-pressed", on); });
        apply();
      });
    });
    search.addEventListener("input", apply);
    apply();
  }

  var el = function (tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  // Publications: on mouse devices, a hovered card shows its figure in a preview panel beside it.
  if (list && window.matchMedia("(hover: hover)").matches) {
    var pv = el("div", "figpv"), pvImg = el("img"), pvCap = el("p"), cur = null;
    pvImg.alt = ""; pv.setAttribute("aria-hidden", "true");
    pv.appendChild(pvImg); pv.appendChild(pvCap); document.body.appendChild(pv);
    var place = function (li) {
      var r = li.getBoundingClientRect(), w = pv.offsetWidth, h = pv.offsetHeight, gap = 14;
      var left = r.right + gap + w < window.innerWidth - 8 ? r.right + gap
        : r.left - gap - w > 8 ? r.left - gap - w
        : Math.max(8, Math.min(window.innerWidth - w - 8, r.left));
      var top = Math.max(84, Math.min(window.innerHeight - h - 12, r.top + r.height / 2 - h / 2));
      pv.style.left = left + "px"; pv.style.top = top + "px";
    };
    var showFig = function (li) {
      var img = li.querySelector(".pub__fig img");
      if (!img) return;
      cur = li;
      pvImg.onload = function () { if (cur === li) place(li); };
      pvImg.src = img.getAttribute("src");
      pvCap.textContent = li.querySelector(".pub__fig figcaption").textContent;
      place(li);
      pv.classList.add("is-on");
    };
    var hideFig = function () { cur = null; pv.classList.remove("is-on"); };
    list.addEventListener("mouseover", function (e) {
      var li = e.target.closest(".has-fig");
      if (!li) hideFig(); else if (li !== cur) showFig(li);
    });
    list.addEventListener("mouseleave", hideFig);
    list.addEventListener("focusin", function (e) { var li = e.target.closest(".has-fig"); if (li) showFig(li); else hideFig(); });
    list.addEventListener("focusout", hideFig);
    window.addEventListener("scroll", hideFig, { passive: true });
  }

  // ORCID: works on the ORCID record that are not on this page yet are added,
  // and the peer-review line is refreshed. Without ORCID the page stays as written.
  var ORCID = "0000-0002-1399-7503";
  var orcid = function (path) {
    return fetch("https://pub.orcid.org/v3.0/" + ORCID + "/" + path, { headers: { Accept: "application/json" } })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  };
  var words = function (t) {
    return (t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").split(" ").filter(function (w) { return w.length > 2; });
  };
  var similar = function (a, b) {
    var A = {}, B = {}, inter = 0;
    a.forEach(function (w) { A[w] = 1; });
    b.forEach(function (w) { B[w] = 1; });
    Object.keys(A).forEach(function (w) { if (B[w]) inter++; });
    var union = Object.keys(A).length + Object.keys(B).length - inter;
    return union ? inter / union : 0;
  };
  var insertByYear = function (ol, li, year) {
    var after = Array.prototype.find.call(ol.children, function (c) {
      var y = c.querySelector(".pub__year");
      return y && y.textContent < year;
    });
    ol.insertBefore(li, after || null);
  };

  if (list && window.fetch) {
    var talks = document.querySelector("#publications .more .pubs");
    orcid("works").then(function (data) {
      var known = {}, titles = [], added = 0;
      document.querySelectorAll('#publications a[href*="doi.org/"]').forEach(function (a) {
        known[decodeURIComponent(a.href.split("doi.org/")[1]).toLowerCase()] = 1;
      });
      document.querySelectorAll("#publications .pub__title").forEach(function (t) { titles.push(words(t.textContent)); });

      (data.group || []).forEach(function (g) {
        var w = (g["work-summary"] || [])[0];
        if (!w) return;
        var doi = "";
        ((w["external-ids"] || {})["external-id"] || []).forEach(function (e) {
          if (e["external-id-type"] === "doi") doi = (e["external-id-value"] || "").toLowerCase();
        });
        var title = ((w.title || {}).title || {}).value || "";
        var tw = words(title);
        if (!title || (doi && known[doi])) return;
        if (titles.some(function (t) { return similar(t, tw) >= 0.5; })) return;

        var year = (((w["publication-date"] || {}).year) || {}).value || "";
        var venue = (w["journal-title"] || {}).value || "";
        var url = doi ? "https://doi.org/" + doi : ((w.url || {}).value || "");
        if (!/^https?:\/\//i.test(url)) url = "https://orcid.org/" + ORCID;
        var conf = /^conference/.test(w.type || "");

        var li = el("li", "pub pub--orcid");
        var body = el("div");
        var a = el("a", "pub__title", title);
        a.href = url; a.target = "_blank"; a.rel = "noopener";
        var v = el("p", "pub__venue");
        if (venue) { v.appendChild(el("i", null, venue)); v.appendChild(document.createTextNode(" ")); }
        v.appendChild(el("span", "badge", "via ORCID"));
        body.appendChild(a); body.appendChild(v);

        if (conf && talks) {
          li.appendChild(el("span", "pub__year", year)); li.appendChild(body);
          insertByYear(talks, li, year);
        } else {
          li.dataset.cat = w.type === "preprint" ? "preprint" : "";
          li.dataset.year = year;
          li.appendChild(body);
          var group = list.querySelector('.pubyear[data-year="' + year + '"]');
          if (!group) {
            group = el("section", "pubyear"); group.dataset.year = year;
            var h = el("h3", "pubyear__label");
            h.appendChild(el("span", null, year || "Undated")); h.appendChild(el("small"));
            group.appendChild(h); group.appendChild(el("ol", "pubs pubs--cards"));
            var after = Array.prototype.find.call(list.children, function (g) { return (g.dataset.year || "") < year; });
            list.insertBefore(group, after || null);
          }
          group.querySelector("ol").appendChild(li);
        }
        titles.push(tw);
        if (doi) known[doi] = 1;
        added++;
      });
      if (added) apply();
    }).catch(function () {});

    var rev = document.getElementById("orcidReviews");
    if (rev) orcid("peer-reviews").then(function (data) {
      var names = {
        "1664-8021": "Frontiers in Genetics", "1177-1062": "Molecular Diagnosis & Therapy", "1179-2000": "Molecular Diagnosis & Therapy",
        "2296-634X": "Frontiers in Cell and Developmental Biology", "2296-4185": "Frontiers in Bioengineering and Biotechnology",
        "2234-943X": "Frontiers in Oncology", "1664-462X": "Frontiers in Plant Science", "1662-453X": "Frontiers in Neuroscience",
        "1664-2392": "Frontiers in Endocrinology", "2046-1402": "F1000Research", "1664-3224": "Frontiers in Immunology"
      };
      var per = {}, total = 0;
      (data.group || []).forEach(function (g) {
        var id = ((((g["external-ids"] || {})["external-id"] || [])[0] || {})["external-id-value"] || "").replace(/^issn:/i, "");
        var n = 0;
        (g["peer-review-group"] || []).forEach(function (x) { n += (x["peer-review-summary"] || []).length; });
        var name = names[id.toUpperCase()] || names[id] || "ISSN " + id;
        per[name] = (per[name] || 0) + n;
        total += n;
      });
      if (!total) return;
      var journals = Object.keys(per).sort(function (x, y) { return per[y] - per[x] || x.localeCompare(y); });
      rev.querySelector('[data-k="total"]').textContent = total;
      rev.querySelector('[data-k="journals"]').textContent = journals.length;
      rev.querySelector('[data-k="list"]').textContent = journals.map(function (j) {
        return per[j] > 1 ? j + " (" + per[j] + ")" : j;
      }).join(", ");
    }).catch(function () {});
  }

  // Writing: Substack posts from data/writing.json (refreshed daily by the site build).
  var postList = document.getElementById("postList");
  var getJSON = function (url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); });
  };
  if (postList) {
    getJSON("data/writing.json").then(function (posts) {
      posts.forEach(function (p) {
        var a = el("a", "post");
        a.href = p.url; a.target = "_blank"; a.rel = "noopener";
        if (p.image) {
          var img = el("img", "post__img");
          img.src = p.image; img.alt = ""; img.loading = "lazy"; img.decoding = "async";
          a.appendChild(img);
        }
        var body = el("div", "post__body");
        var d = new Date(p.date + "T12:00:00Z");
        body.appendChild(el("span", "post__meta",
          d.toLocaleDateString("en-GB", { month: "short", year: "numeric" }) + " · " + p.minutes + " min read"));
        body.appendChild(el("h3", null, p.title));
        if (p.subtitle && p.subtitle !== p.title) body.appendChild(el("p", null, p.subtitle));
        a.appendChild(body);
        postList.appendChild(a);
      });
    }).catch(function () {});
  }

  // Photos: data/gallery.json lists the pictures uploaded to gallery/; the section stays hidden while it is empty.
  var gallery = document.getElementById("gallery"), box = document.getElementById("lightbox");
  if (gallery && box && box.showModal) {
    var photos = [], at = 0, boxImg = box.querySelector("img"), boxCap = box.querySelector("figcaption");
    var show = function (i) {
      at = (i + photos.length) % photos.length;
      boxImg.src = photos[at].src; boxImg.alt = photos[at].caption;
      boxCap.textContent = photos[at].caption;
    };
    getJSON("data/gallery.json").then(function (list) {
      photos = list;
      if (!photos.length) return;
      var grid = document.getElementById("galleryGrid");
      photos.forEach(function (p, i) {
        var li = el("li"), b = el("button"), img = el("img");
        b.type = "button"; b.setAttribute("aria-label", "Open photo: " + p.caption);
        img.src = p.thumb; img.alt = p.caption; img.loading = "lazy"; img.decoding = "async";
        img.width = 640; img.height = Math.round(640 * p.h / p.w);
        b.appendChild(img); li.appendChild(b); grid.appendChild(li);
        b.addEventListener("click", function () { show(i); box.showModal(); });
      });
      box.classList.toggle("lightbox--single", photos.length < 2);
      gallery.hidden = false;
    }).catch(function () {});
    box.querySelector(".lightbox__close").addEventListener("click", function () { box.close(); });
    box.querySelector(".lightbox__nav--prev").addEventListener("click", function () { show(at - 1); });
    box.querySelector(".lightbox__nav--next").addEventListener("click", function () { show(at + 1); });
    box.addEventListener("click", function (e) { if (e.target === box) box.close(); });
    box.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") show(at - 1);
      if (e.key === "ArrowRight") show(at + 1);
    });
  }

  // Roots: hovering a step lights up its place on the map.
  var roots = document.querySelector(".roots");
  if (roots) {
    var light = function (place) {
      roots.querySelectorAll("[data-place]").forEach(function (n) {
        n.classList.toggle("is-on", !!place && n.getAttribute("data-place") === place);
      });
    };
    roots.querySelectorAll(".roots__story li").forEach(function (li) {
      var on = function () { light(li.getAttribute("data-place")); };
      li.addEventListener("mouseenter", on);
      li.addEventListener("focusin", on);
    });
    roots.querySelector(".roots__story").addEventListener("mouseleave", function () { light(null); });
  }

  // Hero background: twinkling stars and a drifting network of glowing nodes.
  var canvas = document.querySelector(".hero__net");
  if (canvas && canvas.getContext) {
    var ctx = canvas.getContext("2d");
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var colors = ["255,0,119", "34,211,238", "139,92,246"];
    var stars = [], nodes = [], W = 0, H = 0, running = false, raf = 0, t = 0;
    var mx = 0, my = 0, px = 0, py = 0;

    var size = function () {
      var r = canvas.getBoundingClientRect();
      W = r.width; H = r.height;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = []; nodes = [];
      var ns = Math.round(W * H / 2600), nn = Math.round(Math.min(60, W * H / 22000));
      for (var i = 0; i < ns; i++) {
        stars.push({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.1 + .2,
          a: Math.random() * .6 + .15, s: Math.random() * 2 + .5, p: Math.random() * 6.28, d: Math.random() * .6 + .2 });
      }
      for (var k = 0; k < nn; k++) {
        nodes.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .22, vy: (Math.random() - .5) * .22,
          r: Math.random() * 1.8 + 1.2, c: colors[k % 3] });
      }
    };

    var draw = function () {
      ctx.clearRect(0, 0, W, H);
      px += (mx - px) * .05; py += (my - py) * .05;
      var i, j;
      for (i = 0; i < stars.length; i++) {
        var s = stars[i];
        var a = s.a * (still ? 1 : .55 + .45 * Math.sin(t * s.s * .02 + s.p));
        ctx.fillStyle = "rgba(255,255,255," + a.toFixed(3) + ")";
        ctx.beginPath(); ctx.arc(s.x + px * s.d * 12, s.y + py * s.d * 12, s.r, 0, 6.283); ctx.fill();
      }
      var max = 150;
      ctx.lineWidth = 1;
      for (i = 0; i < nodes.length; i++) {
        var n1 = nodes[i];
        for (j = i + 1; j < nodes.length; j++) {
          var n2 = nodes[j], dx = n1.x - n2.x, dy = n1.y - n2.y, d = Math.sqrt(dx * dx + dy * dy);
          if (d < max) {
            ctx.strokeStyle = "rgba(" + n1.c + "," + ((1 - d / max) * .35).toFixed(3) + ")";
            ctx.beginPath(); ctx.moveTo(n1.x + px * 22, n1.y + py * 22); ctx.lineTo(n2.x + px * 22, n2.y + py * 22); ctx.stroke();
          }
        }
      }
      for (i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        ctx.shadowColor = "rgba(" + n.c + ",1)"; ctx.shadowBlur = 12;
        ctx.fillStyle = "rgba(" + n.c + ",.9)";
        ctx.beginPath(); ctx.arc(n.x + px * 22, n.y + py * 22, n.r, 0, 6.283); ctx.fill();
      }
      ctx.shadowBlur = 0;
    };

    var step = function () {
      t++;
      nodes.forEach(function (p) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < -20) p.x = W + 20; if (p.x > W + 20) p.x = -20;
        if (p.y < -20) p.y = H + 20; if (p.y > H + 20) p.y = -20;
      });
      draw();
      if (running) raf = requestAnimationFrame(step);
    };

    size(); draw();
    var resizeTimer;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { size(); draw(); }, 150);
    });

    if (!still) {
      window.addEventListener("pointermove", function (e) {
        mx = e.clientX / window.innerWidth - .5; my = e.clientY / window.innerHeight - .5;
      }, { passive: true });
      if ("IntersectionObserver" in window) {
        new IntersectionObserver(function (e) {
          var vis = e[0].isIntersecting;
          if (vis && !running) { running = true; raf = requestAnimationFrame(step); }
          if (!vis && running) { running = false; cancelAnimationFrame(raf); }
        }).observe(canvas);
      }
    }
  }
})();
