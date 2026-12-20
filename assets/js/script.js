// Page behaviour: pick a patch, show it on the VT+ photo panel or on the drawn
// VT series panel, and filter the list. Conversion rules live in convert.js.
(function () {
    "use strict";

    var patches = window.arrayJSON || [];
    var byId = function (id) { return document.getElementById(id); };

    var stage = byId("stage");
    var ampSelect = byId("select-amp");
    var search = byId("search");
    var rows = Array.prototype.slice.call(document.querySelectorAll("#list tbody tr"));
    var QUALITY = { exact: "Exact", close: "Close", rough: "Rough" };

    var selected = null;
    var conversions = patches.map(function (patch) { return VTConvert.convert(patch); });

    // ---------- Small helpers ----------

    function hasSettings(patch) {
        return patch["Amp style"] !== null;
    }

    function mode() {
        return ampSelect.value; // "plus" or "vt"
    }

    function maxWatts() {
        return Number(ampSelect.selectedOptions[0].dataset.watts);
    }

    function rotate(id, degrees) {
        byId(id).style.transform = "rotate(" + degrees + "deg)";
    }

    function svgPoint(cx, cy, radius, degrees) {
        var rad = degrees * Math.PI / 180;
        return { x: cx + radius * Math.sin(rad), y: cy - radius * Math.cos(rad), sin: Math.sin(rad), cos: Math.cos(rad) };
    }

    // An 11-position dial: position 1 sits at 7 o'clock, 6 at the top, 11 at 5 o'clock.
    function dialAngle(position) {
        return -150 + 30 * (position - 1);
    }

    // A 0-100 knob sweeps the same 300 degrees.
    function knobAngle(value) {
        return -150 + 3 * value;
    }

    // ---------- VT+ panel (photo with knob images) ----------

    function applyPlus(patch) {
        var watts = maxWatts();
        rotate("knob-amp", 30 * patch["Amp style"]);
        rotate("power", Math.min(30 + 3 * (patch["PowerLevel"] * patch["AmpPower"] / watts), 330));
        ["Gain", "Volume", "Treble", "Middle", "Bass", "Master"].forEach(function (name) {
            rotate(name.toLowerCase(), 30 + 3 * patch[name]);
        });
        rotate("pedal-selector", 30 * patch["Effect1"]);
        rotate("pedal-value", 30 + 3 * patch["Edit1"]);
        rotate("mod", 30 * patch["Effect2"]);
        rotate("depth", 30 + 3 * patch["Edit2"]);
        rotate("reverb-selector", 30 + 3 * patch["Edit3"]);

        // "Red-Green" is the two-colour LED as a bitmask: 1 red, 2 green, 3 both (orange).
        var colour = VTConvert.PLUS_BANKS[Number(patch["Red-Green"])] || VTConvert.PLUS_BANKS[2];
        byId("led-amp").src = "assets/images/" + colour.colour + ".png";
    }

    function resetPlus() {
        Array.prototype.forEach.call(document.querySelectorAll(".vtplus-stage .knob"), function (knob) {
            knob.style.transform = "";
        });
        byId("led-amp").src = "assets/images/green.png";
    }

    // The photo panel is laid out at 1500px wide; scale it to the space available.
    function fitPlusPanel() {
        var wrap = byId("vtplus-wrap");
        var width = wrap.clientWidth;
        if (!width) {
            return;
        }
        // On a phone the panel stays readable and scrolls sideways instead.
        var scale = Math.max(width, 760) / 1500;
        var size = byId("vtplus-size");
        byId("vtplus-stage").style.transform = "scale(" + scale + ")";
        size.style.width = (1500 * scale) + "px";
        size.style.height = (313 * scale) + "px";
    }

    // ---------- VT series panel (drawn) ----------

    var AMP_DIAL = { cx: 300, cy: 165 };
    var FX_DIAL = { cx: 640, cy: 392 };
    var VT_KNOBS = ["gain", "volume", "treble", "middle", "bass", "reverb", "master"];

    function chickenHead(id, cx, cy, r) {
        return '<g transform="translate(' + cx + " " + cy + ')"><g class="ptr" id="' + id + '">' +
            '<circle r="' + r + '" fill="none"/>' +
            '<circle r="' + (r * 0.6) + '" fill="#e9dfbf" stroke="#9c9272" stroke-width="2"/>' +
            '<path d="M' + (-r * 0.2) + " " + (r * 0.72) + "L" + (-r * 0.09) + " " + (-r * 0.98) + "L" + (r * 0.09) + " " + (-r * 0.98) +
            "L" + (r * 0.2) + " " + (r * 0.72) + 'Z" fill="#f6efd8" stroke="#9c9272" stroke-width="2" stroke-linejoin="round"/>' +
            "</g></g>";
    }

    function blackKnob(id, cx, cy, r) {
        return '<g transform="translate(' + cx + " " + cy + ')"><g class="ptr" id="' + id + '">' +
            '<circle r="' + r + '" fill="#1d1d1d" stroke="#5a5a5a" stroke-width="2"/>' +
            '<line x1="0" y1="' + (-r * 0.2) + '" x2="0" y2="' + (-r + 3) + '" stroke="#fff" stroke-width="5" stroke-linecap="round"/>' +
            "</g></g>";
    }

    function anchorFor(point) {
        return point.sin < -0.2 ? "end" : point.sin > 0.2 ? "start" : "middle";
    }

    function buildVtPanel() {
        var s = '<svg viewBox="0 0 1500 480" role="img" aria-label="VT series control panel showing this patch">' +
            '<rect width="1500" height="480" fill="#111"/>' +
            '<rect x="18" y="18" width="1464" height="262" rx="26" fill="none" stroke="#cfcfcf" stroke-width="3"/>';

        // Input jack
        s += '<text class="t-small" x="66" y="60" text-anchor="middle">INPUT</text>' +
            '<circle cx="66" cy="165" r="17" fill="#2b2b2b" stroke="#8a8a8a" stroke-width="4"/><circle cx="66" cy="165" r="7" fill="#000"/>';

        // Amp dial with both banks' names at each position
        s += '<text class="t-title" x="124" y="60">22 AMPS</text>';
        for (var i = 1; i <= 11; i++) {
            var dot = svgPoint(AMP_DIAL.cx, AMP_DIAL.cy, 56, dialAngle(i));
            var at = svgPoint(AMP_DIAL.cx, AMP_DIAL.cy, 78, dialAngle(i));
            var first = at.cos > 0.9 ? at.y - 15 : at.cos < -0.8 ? at.y + 12 : at.y - 2;
            // The two positions either side of the top would run into the top label.
            if (i === 5 || i === 7) {
                at.x += i === 5 ? -20 : 20;
            }
            s += '<circle cx="' + dot.x + '" cy="' + dot.y + '" r="3" fill="#bbb"/>' +
                '<text class="t-dial" id="vt-amp-A-' + i + '" text-decoration="underline" text-anchor="' + anchorFor(at) +
                '" x="' + at.x + '" y="' + first + '">' + VTConvert.VT_AMPS.A[i - 1] + "</text>" +
                '<text class="t-dial" id="vt-amp-B-' + i + '" text-anchor="' + anchorFor(at) +
                '" x="' + at.x + '" y="' + (first + 15) + '">' + VTConvert.VT_AMPS.B[i - 1] + "</text>";
        }
        s += chickenHead("vt-amp", AMP_DIAL.cx, AMP_DIAL.cy, 40);

        // Bank light
        s += '<text class="t-small" x="548" y="84" text-anchor="middle">BANK</text>' +
            '<circle id="vt-bank-led" cx="548" cy="108" r="9" fill="#333" stroke="#000" stroke-width="2"/>' +
            '<text class="t-readout" id="vt-bank-text" x="548" y="142" text-anchor="middle"></text>';

        // The seven main knobs
        VT_KNOBS.forEach(function (name, index) {
            var x = 650 + index * 125;
            s += '<text class="t-title" x="' + x + '" y="60" text-anchor="middle">' + name.toUpperCase() + "</text>" +
                chickenHead("vt-" + name, x, 160, 46) +
                '<text class="t-value" id="vt-' + name + '-value" x="' + x + '" y="252" text-anchor="middle"></text>';
        });

        // Manual mode reminder
        s += '<circle cx="52" cy="386" r="7" fill="#ff4d3d"/>' +
            '<text x="72" y="384" font-size="16">MANUAL MODE</text>' +
            '<text class="t-small" x="72" y="403">press MANUAL first</text>';

        // Effects dial
        s += '<text class="t-title" x="' + FX_DIAL.cx + '" y="310" text-anchor="middle">EFFECTS</text>';
        VTConvert.VT_EFFECTS.forEach(function (name, index) {
            var angle = dialAngle(index + 1);
            var dot = svgPoint(FX_DIAL.cx, FX_DIAL.cy, 42, angle);
            var at = svgPoint(FX_DIAL.cx, FX_DIAL.cy, 56, angle);
            s += '<circle cx="' + dot.x + '" cy="' + dot.y + '" r="3" fill="#bbb"/>' +
                '<text class="t-dial" id="vt-fx-' + (index + 1) + '" text-anchor="' + anchorFor(at) + '" x="' + at.x +
                '" y="' + (at.cos > 0.9 ? at.y - 2 : at.cos < -0.8 ? at.y + 12 : at.y + 5) + '">' + name + "</text>";
        });
        s += blackKnob("vt-fx", FX_DIAL.cx, FX_DIAL.cy, 30);

        // TAP, EDIT and BYPASS
        s += '<text x="900" y="332" font-size="16" text-anchor="middle">TAP</text>' +
            '<circle cx="900" cy="352" r="6" fill="#4a1512"/>' +
            '<circle cx="900" cy="398" r="19" fill="#1d1d1d" stroke="#5a5a5a" stroke-width="2"/>' +
            '<text x="1060" y="332" font-size="16" text-anchor="middle">EDIT</text>' +
            blackKnob("vt-edit", 1060, 394, 30) +
            '<text class="t-readout" id="vt-edit-text" x="1060" y="456" text-anchor="middle"></text>' +
            '<text x="1220" y="332" font-size="16" text-anchor="middle">BYPASS</text>' +
            '<circle id="vt-bypass-led" cx="1220" cy="352" r="6" fill="#4a1512"/>' +
            '<circle cx="1220" cy="398" r="19" fill="#1d1d1d" stroke="#5a5a5a" stroke-width="2"/>' +
            '<text class="t-readout" id="vt-bypass-text" x="1220" y="456" text-anchor="middle"></text>' +
            '<rect x="1320" y="368" width="150" height="52" rx="6" fill="none" stroke="#777" stroke-width="2"/>' +
            '<text class="t-title" x="1395" y="402" text-anchor="middle">VT SERIES</text>';

        byId("vt-wrap").innerHTML = s + "</svg>";
    }

    function highlight(prefix, id) {
        Array.prototype.forEach.call(document.querySelectorAll('.vt-wrap [id^="' + prefix + '"].on'), function (el) {
            el.classList.remove("on");
        });
        if (id) {
            byId(id).classList.add("on");
        }
    }

    function applyVt(conversion) {
        var amp = conversion.amp;
        rotate("vt-amp", dialAngle(amp.pos));
        highlight("vt-amp-", "vt-amp-" + amp.bank + "-" + amp.pos);
        byId("vt-bank-led").setAttribute("fill", amp.bank === "A" ? "#48e36b" : "#ff4d3d");
        byId("vt-bank-text").textContent = amp.bank === "A" ? "A · GREEN" : "B · RED";

        VT_KNOBS.forEach(function (name) {
            rotate("vt-" + name, knobAngle(conversion.knobs[name]));
            byId("vt-" + name + "-value").textContent = VTConvert.dial(conversion.knobs[name]);
        });

        var fx = conversion.fx;
        byId("vt-bypass-led").setAttribute("fill", fx.bypass ? "#ff4d3d" : "#4a1512");
        byId("vt-bypass-text").textContent = fx.bypass ? "ON · effects off" : "";
        if (fx.bypass) {
            highlight("vt-fx-", null);
            rotate("vt-edit", knobAngle(0));
            byId("vt-edit-text").textContent = "";
            return;
        }
        rotate("vt-fx", dialAngle(fx.pos));
        highlight("vt-fx-", "vt-fx-" + fx.pos);
        var edit = fx.edit1;
        rotate("vt-edit", knobAngle(edit.value === undefined ? 50 : edit.value));
        byId("vt-edit-text").textContent = edit.label.toUpperCase() + " · " +
            (edit.value === undefined ? edit.text : VTConvert.dial(edit.value));
    }

    function resetVt() {
        ["vt-amp", "vt-fx", "vt-edit"].concat(VT_KNOBS.map(function (name) { return "vt-" + name; })).forEach(function (id) {
            byId(id).style.transform = "";
        });
        VT_KNOBS.forEach(function (name) { byId("vt-" + name + "-value").textContent = ""; });
        highlight("vt-amp-", null);
        highlight("vt-fx-", null);
        byId("vt-bank-led").setAttribute("fill", "#333");
        byId("vt-bypass-led").setAttribute("fill", "#4a1512");
        ["vt-bank-text", "vt-edit-text", "vt-bypass-text"].forEach(function (id) { byId(id).textContent = ""; });
    }

    // ---------- Showing a patch ----------

    function metaLine(patch) {
        var parts = [];
        var inspired = (patch["Inspired by"] || "").trim();
        if (inspired && inspired !== "-") {
            parts.push("Inspired by " + inspired);
        }
        if ((patch["Music style"] || "").trim()) {
            parts.push(patch["Music style"].trim());
        }
        if (patch["Author"]) {
            parts.push("by " + patch["Author"]);
        }
        if (patch["Rating"] && Number(patch["# votes"]) > 0) {
            parts.push("★ " + patch["Rating"] + " (" + patch["# votes"] + (Number(patch["# votes"]) === 1 ? " vote)" : " votes)"));
        }
        return parts.join(" · ");
    }

    function render() {
        var isVt = mode() === "vt";
        document.body.classList.toggle("mode-vt", isVt);
        byId("vtplus-wrap").hidden = isVt;
        byId("vt-wrap").hidden = !isVt;
        byId("songs").hidden = !isVt;
        if (!isVt) {
            fitPlusPanel();
        }

        var badge = byId("patch-badge");
        var convert = byId("convert");
        badge.hidden = true;
        convert.hidden = true;
        if (selected === null) {
            return;
        }

        var patch = patches[selected];
        byId("patch-name").textContent = patch["Name"];
        byId("patch-meta").textContent = metaLine(patch);
        byId("patch-description").textContent = patch["Description"] || "";
        var demo = patch["Demo"] || "";
        byId("patch-demo").hidden = !/^https?:\/\//.test(demo);
        byId("patch-demo-link").href = /^https?:\/\//.test(demo) ? demo : "#";

        var usable = hasSettings(patch);
        stage.classList.toggle("no-settings", !usable);
        byId("patch-note").textContent = usable ? "" : "The settings for this patch were not recovered.";
        if (!usable) {
            // Return the knobs and lights to rest rather than reading blanks as zero.
            resetPlus();
            resetVt();
            return;
        }

        if (!isVt) {
            applyPlus(patch);
            return;
        }
        var conversion = conversions[selected];
        applyVt(conversion);
        badge.hidden = false;
        badge.className = "badge q-" + conversion.quality;
        badge.textContent = QUALITY[conversion.quality] + " match";
        var list = byId("convert-notes");
        list.textContent = "";
        conversion.notes.forEach(function (note) {
            var item = document.createElement("li");
            item.className = "q-" + note.quality;
            var text = document.createElement("span");
            text.textContent = note.text;
            item.appendChild(text);
            list.appendChild(item);
        });
        convert.hidden = false;
    }

    function select(index, options) {
        if (!(index >= 0 && index < patches.length)) {
            return;
        }
        if (selected !== null) {
            rows[selected].classList.remove("selected");
        }
        selected = index;
        rows[index].classList.add("selected");
        render();
        try {
            history.replaceState(null, "", "#" + index);
        } catch (error) { /* file:// pages can't rewrite the address */ }
        if (options && options.scroll) {
            var top = stage.getBoundingClientRect().top;
            if (top < 80 || top > window.innerHeight * 0.5) {
                stage.scrollIntoView({ block: "start" });
            }
        }
    }

    // ---------- Search ----------

    var haystacks = patches.map(function (patch) {
        return [patch["Name"], patch["Inspired by"], patch["Music style"], patch["Author"], patch["Description"]]
            .join(" ").toLowerCase();
    });

    function filter() {
        var query = search.value.trim().toLowerCase();
        var words = query.split(/\s+/).filter(Boolean);
        var shown = 0;
        rows.forEach(function (row, index) {
            var match = words.every(function (word) { return haystacks[index].indexOf(word) !== -1; }) ||
                (/^\d+$/.test(query) && String(index).indexOf(query) === 0);
            row.hidden = !match;
            if (match) {
                shown++;
            }
        });
        byId("count").textContent = query ? shown + " of " + patches.length : patches.length + " patches";
        byId("empty").hidden = shown > 0;
    }

    // ---------- Factory song presets (VT series) ----------

    function buildSongList() {
        var grid = byId("songs-grid");
        [["A", "Bank A · green light"], ["B", "Bank B · red light"]].forEach(function (bank) {
            var column = document.createElement("div");
            var heading = document.createElement("h3");
            heading.textContent = bank[1];
            column.appendChild(heading);
            var list = document.createElement("ol");
            VTConvert.VT_SONGS[bank[0]].forEach(function (song, index) {
                var item = document.createElement("li");
                var title = document.createElement("strong");
                title.textContent = song;
                var amp = document.createElement("span");
                amp.textContent = VTConvert.VT_AMPS[bank[0]][index];
                item.appendChild(title);
                item.appendChild(amp);
                list.appendChild(item);
            });
            column.appendChild(list);
            grid.appendChild(column);
        });
    }

    // ---------- Wiring ----------

    buildVtPanel();
    buildSongList();

    rows.forEach(function (row, index) {
        row.tabIndex = 0;
        var conversion = conversions[index];
        if (conversion) {
            var cell = row.querySelector(".col-match");
            cell.textContent = QUALITY[conversion.quality];
            cell.classList.add("q-" + conversion.quality);
        }
    });

    byId("list").addEventListener("click", function (event) {
        var row = event.target.closest("tbody tr");
        if (row) {
            select(Number(row.dataset.index), { scroll: true });
        }
    });

    byId("list").addEventListener("keydown", function (event) {
        var row = event.target.closest("tbody tr");
        if (row && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            select(Number(row.dataset.index), { scroll: true });
        }
    });

    search.addEventListener("input", filter);
    search.addEventListener("keydown", function (event) {
        if (event.key !== "Enter") {
            return;
        }
        var query = search.value.trim();
        if (/^\d+$/.test(query) && Number(query) < patches.length) {
            select(Number(query), { scroll: true });
            return;
        }
        var first = rows.filter(function (row) { return !row.hidden; })[0];
        if (first) {
            select(Number(first.dataset.index), { scroll: true });
        }
    });

    ampSelect.addEventListener("change", function () {
        try {
            localStorage.setItem("vt-amp", String(ampSelect.selectedIndex));
        } catch (error) { /* private browsing */ }
        render();
    });

    try {
        var saved = Number(localStorage.getItem("vt-amp"));
        if (saved > 0 && saved < ampSelect.options.length) {
            ampSelect.selectedIndex = saved;
        }
    } catch (error) { /* private browsing */ }

    if (window.ResizeObserver) {
        new ResizeObserver(fitPlusPanel).observe(byId("vtplus-wrap"));
    } else {
        window.addEventListener("resize", fitPlusPanel);
    }

    filter();
    render();
    var fromAddress = Number(location.hash.slice(1));
    if (location.hash.length > 1 && fromAddress >= 0 && fromAddress < patches.length) {
        select(fromAddress);
    }
})();
