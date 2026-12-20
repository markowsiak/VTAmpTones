// Converts a VT+ patch (VT20+/40+/80+/120+) into settings for the older VT series
// (VT15/30/50/100). The two panels differ: the VT series has 22 amp models in two
// banks, one combined effects dial with an EDIT knob, spring reverb only, and no
// drive pedals. Model matches come from the two owner's manuals, which describe
// most shared models in the same words.
(function (root, factory) {
    if (typeof module === "object" && module.exports) {
        module.exports = factory();
    } else {
        root.VTConvert = factory();
    }
})(typeof self !== "undefined" ? self : this, function () {
    // VT series amp dial, positions 1-11. Bank A lights green, bank B red.
    var VT_AMPS = {
        A: ["BOUTIQUE CL", "DELUXE TWEED", "SUPER 4X10", "AC15TB", "AC30HH", "EXPRESS TRAIN",
            "AC50CP2", "UK 25TH", "US '90S", "UK MODERN", "BOUTIQUE METAL"],
        B: ["MODDED CL", "TWEED 2X12", "TWEED 4X10", "AC15", "AC30TB", "BOUTIQUE OD",
            "AC30BM", "UK '80S", "CALI METAL", "UK '90S", "METAL BULL"]
    };

    // VT series effects dial, positions 1-11.
    var VT_EFFECTS = ["DELAY", "TAPE ECHO", "CHORUS+DELAY", "COMP+CHORUS", "OCTAVE+CHORUS",
        "CHORUS", "FLANGER", "PHASER", "ROTARY", "TREMOLO", "PITCH"];

    // The song sound built into each VT series amp model (PRESET light red), from the
    // owner's manual. Same order as VT_AMPS.
    var VT_SONGS = {
        A: ["Message In A Bottle", "Sultans Of Swing", "Pride And Joy", "Smoke On The Water", "Still Got The Blues",
            "Tush", "Paranoid", "Sweet Child O'Mine", "Hot for Teacher", "Surfing With The Alien", "For The Love Of God"],
        B: ["Pride (In The Name Of Love)", "Crossroads", "Jessica", "Day Tripper", "Layla", "Free Bird",
            "Tie Your Mother Down", "Walk This Way", "The Trooper", "Smells Like Teen Spirit", "Enter Sandman"]
    };

    var PLUS_AMPS = ["CLEAN", "CALI CLEAN", "US BLUES", "US 2x12", "VOX AC15", "VOX AC30",
        "UK ROCK", "UK METAL", "US HIGAIN", "US METAL", "BTQ METAL"];

    // The CSV's "Red-Green" column is the two-colour LED as a bitmask: 1 = red (CST),
    // 2 = green (STD), 3 = both lit, which shows orange (SPL). Patch descriptions agree:
    // those that name a colour or a signature model only line up when read this way.
    var PLUS_BANKS = { 1: { key: "CST", colour: "red" }, 2: { key: "STD", colour: "green" }, 3: { key: "SPL", colour: "orange" } };

    // For each VT+ dial position: [bank, position, quality, what the VT+ model is].
    // The description is only shown when the match isn't exact.
    var AMP_MAP = [
        { STD: ["A", 1, "exact"],
          SPL: ["B", 1, "rough", "a Japanese 2x12 combo with built-in stereo chorus"],
          CST: ["A", 1, "rough", "a flat, pure clean amp"] },
        { STD: ["A", 3, "close", "an early-60s American 40W combo with a warm clean"],
          SPL: ["B", 2, "exact"],
          CST: ["B", 1, "exact"] },
        { STD: ["B", 3, "exact"],
          SPL: ["A", 2, "close", "a 22W custom American combo that crunches when turned up"],
          CST: ["A", 6, "exact"] },
        { STD: ["A", 3, "close", "a black-faced American 2x12 combo"],
          SPL: ["A", 5, "close", "a 30W hand-wired boutique head in the AC30 style"],
          CST: ["A", 7, "rough", "a crunch amp with an active tone circuit"] },
        { STD: ["A", 4, "exact"],
          SPL: ["B", 4, "exact"],
          CST: ["A", 4, "close", "the thick channel of a small British EL84 head"] },
        { STD: ["B", 5, "exact"],
          SPL: ["A", 5, "exact"],
          CST: ["B", 7, "exact"] },
        { STD: ["B", 3, "close", "a 45W British head from the 60s, itself based on the tweed bass amp"],
          SPL: ["B", 8, "exact"],
          CST: ["B", 8, "rough", "an early-60s hand-wired 50W British head; try a little less gain"] },
        { STD: ["B", 10, "exact"],
          SPL: ["A", 10, "exact"],
          CST: ["A", 8, "exact"] },
        { STD: ["A", 9, "rough", "a 100W boutique head from North Hollywood"],
          SPL: ["A", 9, "close", "the overdrive channel of a 1991 snakeskin 100W head"],
          CST: ["B", 9, "rough", "an original power-metal model"] },
        { STD: ["B", 9, "exact"],
          SPL: ["B", 11, "exact"],
          CST: ["A", 9, "exact"] },
        { STD: ["B", 6, "exact"],
          SPL: ["A", 11, "exact"],
          CST: ["A", 11, "rough", "an original high-gain model with active tone controls"] }
    ];

    // VT+ pedal dial, positions 1-11. Drive pedals have no VT equivalent, so the gain
    // is raised instead: `push` is how far towards full gain a fully-up pedal moves it.
    var PEDALS = [
        { name: "COMP" },
        { name: "ACOUSTIC", lost: "rough", label: "acoustic simulator" },
        { name: "AUTO WAH", lost: "rough", label: "auto wah" },
        { name: "U-VIBE" },
        { name: "BRN OCTAVE" },
        { name: "TREBLE BOOST", drive: true, push: 0.3, lost: "close" },
        { name: "TUBE OD", drive: true, push: 0.35, lost: "close" },
        { name: "GOLD DRIVE", drive: true, push: 0.4, lost: "close" },
        { name: "ORG DIST", drive: true, push: 0.5, lost: "rough" },
        { name: "METAL DIST", drive: true, push: 0.6, lost: "rough" },
        { name: "FUZZ", drive: true, push: 0.6, lost: "rough" }
    ];

    // VT+ mod/delay dial, positions 1-11 -> VT effect name, and what the VT+ DEPTH
    // knob becomes on the VT (EDIT 1 is a plain turn, EDIT 3 is BYPASS + turn).
    var MODS = [
        { name: "CE CHORUS", vt: "CHORUS", edit1: "Depth" },
        { name: "MULTI CHORUS", vt: "CHORUS", edit1: "Depth" },
        { name: "FLANGER", vt: "FLANGER", edit3: "Resonance" },
        { name: "ORG PHASE", vt: "PHASER", edit3: "Resonance" },
        { name: "TWIN TREM", vt: "TREMOLO", edit1: "Depth" },
        { name: "G4 ROTARY", vt: "ROTARY", edit1: "Depth" },
        { name: "PITCH SHIFT", vt: "PITCH", edit1: "Mix" },
        { name: "FILTRON", vt: null },
        { name: "TAPE ECHO", vt: "TAPE ECHO", edit1: "Mix", delay: true },
        { name: "DELAY", vt: "DELAY", edit1: "Mix", delay: true },
        { name: "CHORUS+DELAY", vt: "CHORUS+DELAY", edit1: "Delay mix", delay: true }
    ];

    var RANK = { exact: 0, close: 1, rough: 2 };

    function num(value) {
        return Number(value);
    }

    // Knob values are 0-100; people read knobs as 0-10.
    function dial(value) {
        return (Math.round(value) / 10).toFixed(1).replace(/\.0$/, "");
    }

    function convert(patch) {
        if (!patch || patch["Amp style"] === null || patch["Amp style"] === undefined || patch["Amp style"] === "") {
            return null;
        }

        var notes = [];
        function note(quality, text) {
            notes.push({ quality: quality, text: text });
        }

        // --- Amp model ---
        var plusPos = num(patch["Amp style"]);
        var plusBank = PLUS_BANKS[num(patch["Red-Green"])] || PLUS_BANKS[2];
        var match = AMP_MAP[plusPos - 1][plusBank.key];
        var amp = {
            bank: match[0],
            pos: match[1],
            name: VT_AMPS[match[0]][match[1] - 1],
            quality: match[2],
            plusName: PLUS_AMPS[plusPos - 1],
            plusColour: plusBank.colour
        };
        var bankText = amp.bank === "A" ? "bank A (green light)" : "bank B (red light)";
        if (amp.quality === "exact") {
            note("exact", "Amp: " + amp.name + ", " + bankText + ". Same model as the original.");
        } else {
            note(amp.quality, "Amp: " + amp.name + ", " + bankText + ". This is the closest match: the original (" +
                amp.plusName + ", " + amp.plusColour + ") is " + match[3] + ".");
        }

        // --- Tone knobs ---
        var knobs = {
            gain: num(patch["Gain"]),
            volume: num(patch["Volume"]),
            treble: num(patch["Treble"]),
            middle: num(patch["Middle"]),
            bass: num(patch["Bass"]),
            reverb: 0,
            master: num(patch["Master"])
        };
        var result = { amp: amp, knobs: knobs, notes: notes };

        // --- Effects ---
        var pedal = PEDALS[num(patch["Effect1"]) - 1];
        var pedalValue = num(patch["Edit1"]);
        var pedalOn = !!pedal && pedalValue > 0;
        var mod = MODS[num(patch["Effect2"]) - 1];
        var modValue = num(patch["Edit2"]);
        var modOn = !!mod && modValue > 0;
        var isChorus = modOn && mod.vt === "CHORUS";

        var fx = { bypass: true, name: null, pos: null, edit1: null, edit2: null, edit3: null };
        var pedalUsed = false;

        function useEffect(name) {
            fx.bypass = false;
            fx.name = name;
            fx.pos = VT_EFFECTS.indexOf(name) + 1;
        }

        if (pedalOn && (pedal.name === "COMP" || pedal.name === "BRN OCTAVE") && (isChorus || !modOn)) {
            // The VT pairs these two pedals with a chorus that can be turned off.
            var isComp = pedal.name === "COMP";
            useEffect(isComp ? "COMP+CHORUS" : "OCTAVE+CHORUS");
            fx.edit1 = { label: isComp ? "Comp sensitivity" : "Octave mix", value: pedalValue };
            fx.edit2 = { label: "Chorus speed", text: isChorus ? "by ear" : "not needed" };
            fx.edit3 = { label: "Chorus mix", value: isChorus ? modValue : 0 };
            pedalUsed = true;
            note("exact", "Effects: " + fx.name + ". EDIT sets the " + (isComp ? "compressor" : "octave") + " to " +
                dial(pedalValue) + ". " + (isChorus
                    ? "Hold BYPASS and turn EDIT to set the chorus mix to " + dial(modValue) + "."
                    : "Hold BYPASS and turn EDIT fully left to switch the chorus off."));
        } else if (modOn && mod.vt) {
            useEffect(mod.vt);
            if (mod.edit1) {
                fx.edit1 = { label: mod.edit1, value: modValue };
            } else {
                fx.edit1 = { label: "Depth", text: "by ear" };
            }
            if (mod.delay) {
                fx.edit2 = { label: "Time", text: "tap in time with the song" };
                fx.edit3 = { label: "Feedback", text: "by ear" };
                note("exact", "Effects: " + fx.name + ". EDIT sets the mix to " + dial(modValue) +
                    ". Tap TAP in time with the song for the delay time. Repeats (BYPASS + EDIT) are by ear.");
            } else if (mod.edit3) {
                fx.edit2 = { label: "Speed", text: "by ear" };
                fx.edit3 = { label: mod.edit3, value: modValue };
                note("exact", "Effects: " + fx.name + ". Hold BYPASS and turn EDIT to set the resonance to " +
                    dial(modValue) + ". Depth and speed are by ear.");
            } else if (mod.vt === "PITCH") {
                fx.edit2 = { label: "Pitch", text: "by ear" };
                note("exact", "Effects: PITCH. EDIT sets the mix to " + dial(modValue) +
                    ". Press TAP to step through the pitch intervals.");
            } else {
                fx.edit2 = { label: "Speed", text: "by ear" };
                if (mod.vt === "CHORUS") {
                    fx.edit3 = { label: "Mix", text: "by ear" };
                }
                note("exact", "Effects: " + fx.name + ". EDIT sets the depth to " + dial(modValue) +
                    ". Tap TAP for the speed.");
            }
        } else if (pedalOn && pedal.name === "U-VIBE" && !modOn) {
            useEffect("PHASER");
            fx.edit1 = { label: "Depth", text: "by ear" };
            fx.edit2 = { label: "Speed", value: pedalValue };
            fx.edit3 = { label: "Resonance", text: "by ear" };
            pedalUsed = true;
            note("close", "Effects: PHASER, standing in for the U-Vibe pedal. Hold TAP and turn EDIT to set the speed to " +
                dial(pedalValue) + ".");
        }

        if (modOn && !mod.vt) {
            note("rough", "The " + mod.name + " effect has no equivalent on this amp, so it is left out.");
        }

        // --- Pedals that could not be carried over ---
        if (pedalOn && !pedalUsed) {
            if (pedal.drive) {
                var raised = Math.min(100, Math.round(knobs.gain + pedal.push * (pedalValue / 100) * (100 - knobs.gain)));
                if (raised - knobs.gain >= 5) {
                    result.gainWas = knobs.gain;
                    knobs.gain = raised;
                    note(pedal.lost, "The original uses a " + pedal.name + " pedal, which this amp doesn't have. Gain is raised from " +
                        dial(result.gainWas) + " to " + dial(raised) + " to make up for it. Adjust by ear.");
                } else {
                    // Too small a change to be worth moving the knob for.
                    note("close", "The original uses a " + pedal.name + " pedal, which this amp doesn't have. " +
                        "It adds very little here, so the gain is left as it is.");
                }
            } else if (pedal.name === "COMP") {
                note("close", "The original also uses a compressor. This amp can only run it together with chorus, so it is left out.");
            } else if (pedal.name === "BRN OCTAVE") {
                note("rough", "The original also uses an octave pedal. This amp can only run it together with chorus, so it is left out.");
            } else if (pedal.name === "U-VIBE") {
                note("close", "The original also uses a U-Vibe pedal. This amp runs one effect at a time, so it is left out.");
            } else {
                note(pedal.lost, "The original uses the " + pedal.label + " pedal, which this amp doesn't have.");
            }
        }

        if (fx.bypass) {
            note("exact", "Effects: off. Press BYPASS so its light is on.");
        }
        result.fx = fx;

        // --- Reverb: the VT+ knob runs room, spring, hall in thirds; the VT is spring only ---
        var reverb = num(patch["Edit3"]);
        if (reverb > 0) {
            var type, amount;
            if (reverb <= 33) {
                type = "room";
                amount = reverb / 33;
            } else if (reverb <= 66) {
                type = "spring";
                amount = (reverb - 33) / 33;
            } else {
                type = "hall";
                amount = (reverb - 66) / 34;
            }
            knobs.reverb = Math.max(1, Math.round(amount * 100));
            result.reverbType = type;
            if (type === "spring") {
                note("exact", "Reverb: spring, at " + dial(knobs.reverb) + ".");
            } else {
                note("close", "Reverb: the original uses " + type + " reverb. This amp has spring only, set to " +
                    dial(knobs.reverb) + ".");
            }
        }

        var worst = "exact";
        notes.forEach(function (n) {
            if (RANK[n.quality] > RANK[worst]) {
                worst = n.quality;
            }
        });
        result.quality = worst;
        return result;
    }

    return { convert: convert, dial: dial, VT_AMPS: VT_AMPS, VT_EFFECTS: VT_EFFECTS, VT_SONGS: VT_SONGS, PLUS_BANKS: PLUS_BANKS };
});
