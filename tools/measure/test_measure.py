"""Every way in which the tool once said "nothing got slower" when it should not have. Made-up visits, no device, a second:

  python3 tools/measure/test_measure.py

Not covered: most of what visit.js does, turning the screen, fetching origin/main, and the number the command ends with.
With BROWSER=1 it also breaks the real page on purpose, in a hidden Chrome (three minutes)."""
import json, os, re, sys, tempfile, time, unittest, urllib.error, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import measure, serve
from page import page

PRESS = dict(home=900, seal=1000, moves=1300, landed=3700)
def visit(version, what, run, frame=16.7, shelf=2000, leather=130, book=2800, flat=False, failed=None, problems=(), errors=(), agent="Mac", turned=True, **marks):
    """A visit in which all went well, unless told otherwise."""
    at = {**PRESS, **marks}
    if what == "use":
        at.update({"book": 5000, "book open": 5000 + book}); t = at["book open"] + 800
        for a, b, ms in (("back", "book back", 2000), ("pens", "pens done", 2900), ("records", "records out", 1800), ("record", "record on", 3500)): at[a], at[b] = t, t + ms; t += ms + 500
        end = t
    else: end = 3700 + shelf + 3000
    M = [[k, v] for k, v in at.items() if v is not None] + ([["not turned", end]] if not turned else []) + [["end", end]]
    F = [i * frame for i in range(int(end / frame) + 1)]
    S = [[f, int(f > 3600 and not (flat and f < 4200)), int(f > 3700 + shelf), int(f > 3700 + shelf), 1, "home" if f < 1300 else "unroll" if f < 3700 else "rest"] for f in F]
    start = 3700 + shelf - 200 - leather
    return dict(version=version, run=run, redone=0, what=what, failed=failed, problems=list(problems), said=[["error", e] for e in errors], missing=[], marks=M, frames=F, seen=S, agent=agent,
        steps=[["if (y % 8 === 7) await rest();", start], ["await rest(); step();", start + leather]], wash=[[3750 + i * frame, i / 100] for i in range(100)])
def sitting(new=lambda what, run: {}, old=lambda what, run: {}, runs=3, **both):
    return [visit(n, w, r, **{**both, **f(w, r)}) for r in range(runs) for n, f in (("old", old), ("new", new)) for w in ("still", "again", "use")]
def lost(v): return {**v, "failed": "the page never answered", "marks": [], "frames": [], "seen": [], "steps": [], "wash": []}
def title(found, **more):
    f = {"device": "x", "kind": "mac", "runs": 3, "old": "a", "new": "b", "when": "", "minutes": 1, "slowed": 0, "dirty": False, "redone": 0, **found, **more}
    return re.search(r"<h1[^>]*>(.*?)</h1>", page(f, {}, measure.LIMITS, measure.VISITS, "en"))[1]
def look(results, kind="mac", runs=3, **k): return measure.compare(results, kind, runs, **k)
def red(found): return [x.get("key") or x["name"][1] for x in found["rows"] + found["steps"] if x["verdict"] == "red"] + [w["what"] for w in found["wrong"] if w["red"]]

class Judging(unittest.TestCase):
    def test_all_well(self):
        f = look(sitting()); self.assertEqual((f["state"], red(f), f["gaps"]), ("ok", [], [])); self.assertEqual(title(f), "Nothing got slower")
    # 1. Runs that were lost
    def test_no_run_worked(self):
        f = look([lost(v) for v in sitting()]); self.assertEqual(f["state"], "unsure"); self.assertNotIn("Nothing", title(f))
    def test_two_of_three_lost(self):
        for n in ("old", "new"): self.assertNotEqual(look([lost(v) if v["version"] == n and v["run"] else v for v in sitting()])["state"], "ok", n)
    def test_no_results_at_all(self): self.assertEqual(look([])["state"], "unsure")
    def test_fewer_than_three_runs(self): self.assertEqual(look(sitting(runs=1), runs=1)["state"], "unsure")
    def test_one_number_missing(self): self.assertEqual(look(sitting(lambda w, r: {"moves": None} if r == 0 else {}))["state"], "unsure")
    def test_no_frames(self):
        f = look([{**v, "frames": []} for v in sitting()]); self.assertEqual(f["state"], "unsure"); self.assertIn(None, next(x for x in f["rows"] if x["key"] == "roll")["new"])
    # 2. Faults are counted
    def test_fault_that_comes_more_often(self):
        f = look(sitting(lambda w, r: {"errors": ["boom"]} if w == "use" else {}, lambda w, r: {"errors": ["boom"]} if w == "use" and r == 0 else {})); self.assertEqual(red(f), ["boom"])
    def test_same_fault_as_often(self): self.assertEqual(look(sitting(errors=["boom"]))["state"], "ok")
    def test_same_fault_at_another_address(self):
        f = look(sitting(lambda w, r: {"errors": [f"could not load http://127.0.0.1:2/r-b-{r}/a.js"]}, lambda w, r: {"errors": [f"could not load http://127.0.0.1:1/r-a-{r}/a.js"]})); self.assertEqual(red(f), [])
    def test_flat_picture_in_first_visits_only(self): self.assertEqual(red(look(sitting(lambda w, r: {"flat": w == "still"}))), ["the flat picture was in view (First visit)"])
    # 3. One odd run
    def test_one_slow_old_run_hides_nothing(self): self.assertEqual(measure.judge([20, 20, 200], [150] * 3, {"ms": 25, "part": .4}, 3), "yellow")
    def test_one_slow_new_run_is_chance(self): self.assertEqual(measure.judge([20] * 3, [20, 20, 200], {"ms": 25, "part": .4}, 3), "ok")
    def test_two_slow_new_runs_are_not(self): self.assertEqual(measure.judge([20] * 3, [20, 150, 150], {"ms": 25, "part": .4}, 3), "yellow")
    def test_runs_that_overlap_prove_nothing(self): self.assertEqual(measure.judge([20, 30, 60], [20, 60, 90], {"ms": 25, "part": .4}, 3), "ok")
    def test_the_lines_hold_for_any_number_of_runs(self):
        limit = {"ms": 25, "part": .4}
        for slow, said in ((11, "red"), (10, "red"), (9, "yellow"), (8, "yellow"), (7, "ok")): self.assertEqual(measure.judge([20] * 11, [20] * (11 - slow) + [150] * slow, limit, 11), said, slow)
        self.assertEqual(measure.judge([20] * 9, [20] + [150] * 8, limit, 9), "red"); self.assertEqual(measure.judge([20] * 9, [20] * 3 + [150] * 6, limit, 9), "yellow")
        # 107 of 121 pairs is 0.884: over 0.88, but not eight of nine.
        self.assertEqual(measure.judge([100] * 10 + [120], [200] * 7 + [150] * 3 + [100], {"ms": 25, "part": .4}, 11), "yellow")
    def test_shelf_that_comes_early_by_chance(self):
        limit = measure.LIMITS["limits"]["shelf"]; self.assertEqual(measure.judge([7000, 7000, 7900], [7900] * 3, limit, 3, phone=True), "ok"); self.assertEqual(measure.judge([7000] * 3, [8000] * 3, limit, 3, phone=True), "yellow"); self.assertEqual(measure.judge([7000, 7000, 7900], [9100] * 3, limit, 3, phone=True), "red"); self.assertEqual(measure.judge([7000] * 3, [8200] * 3, limit, 3, phone=True), "red")
    def test_yellow_is_in_the_title(self):
        f = look(sitting(lambda w, r: {"shelf": 2300} if w == "still" else {})); self.assertEqual((f["state"], f["red"], f["yellow"] > 0), ("ok", 0, True)); self.assertIn("yellow", title(f))
    def test_records_on_a_phone_a_little_slower(self): self.assertEqual(measure.judge([17] * 3, [31] * 3, measure.LIMITS["limits"]["recordUsual"], 3, phone=True), "yellow")
    def test_colouring_that_is_too_short(self):
        R = sitting()
        for v in R:
            if v["version"] == "new": v["wash"] = [[3750 + i * 16.7, i / 10] for i in range(11)]
        self.assertIn("colour", red(look(R)))
    # 4. The steps of the shelf count
    def test_one_slow_step(self):
        f = look(sitting(lambda w, r: {"leather": 1200} if w == "still" else {})); self.assertEqual((f["state"], f["red"]), ("red", 1)); self.assertEqual(title(f), "1 worse: do not release yet")
    def test_a_renamed_step_is_not_slower(self):
        R = sitting(leather=900)
        for v in R: v["steps"] = [[f"await rest(); {v['version']}", t] for _, t in v["steps"]]
        self.assertEqual(look(R)["state"], "ok")
    def test_steps_not_recorded(self): self.assertEqual(look([{**v, "steps": []} for v in sitting()])["state"], "unsure")
    # 5. The press lasts until the roll moves
    def test_press_ends_when_the_roll_moves(self):
        v = visit("new", "still", 0); v["marks"].insert(2, ["phase", 1150, "unroll"]); self.assertEqual(measure.numbers(v)[0]["press"], 300)
    # 6. Steps that did not work
    def test_step_that_fails_in_the_new_version(self): self.assertEqual(red(look(sitting(lambda w, r: {"problems": ["the record did not change"]} if w == "use" else {}))), ["the record did not change"])
    def test_step_that_fails_in_both(self): self.assertEqual(look(sitting(problems=["the pen did not answer"]))["state"], "unsure")
    def test_phone_that_cannot_be_turned(self):
        f = look(sitting(turned=False), kind="iphone"); self.assertEqual((f["state"], f["not_done"]), ("ok", ["turn"]))
        text = page({**f, "device": "x", "kind": "iphone", "runs": 3, "old": "a", "new": "b", "when": "", "minutes": 1, "slowed": 0, "dirty": False, "redone": 0}, {}, measure.LIMITS, measure.VISITS, "en"); self.assertNotIn("every step worked", text); self.assertIn("Shelf 3D, untouched: 1100 ms", text)
    def test_only_the_old_version_skipped_the_turn(self): self.assertEqual(look(sitting(old=lambda w, r: {"turned": False}), kind="iphone")["not_done"], ["turn"])
    def test_a_little_shorter_is_not_called_slower(self):
        R = sitting()
        for v in R:
            if v["version"] == "new": v["wash"] = [[3750 + i * 15.6, i / 100] for i in range(100)]
        f = look(R); self.assertEqual(next(x["verdict"] for x in f["rows"] if x["key"] == "colour"), "yellow")
        text = page({**f, "device": "x", "kind": "mac", "runs": 3, "old": "a", "new": "b", "when": "", "minutes": 1, "slowed": 0, "dirty": False, "redone": 0}, {}, measure.LIMITS, measure.VISITS, "en"); self.assertIn("<td>shorter, please look</td>", text); self.assertNotIn("<td>a little slower", text)
    # 8. One version against itself
    def test_self_check_is_called_that(self):
        self.assertEqual(title(look(sitting(), same=True)), "Self-check passed: nothing red for the same version")
        self.assertEqual(look(sitting(), same=True, slowed=20)["state"], "missed"); self.assertEqual(look(sitting(lambda w, r: {"frame": 33.4}), same=True, slowed=20)["state"], "slowed")
        self.assertEqual(look(sitting(lambda w, r: {"frame": 33.4}), same=True)["state"], "false alarm")
    def test_half_the_frames(self):
        self.assertTrue({"rollUsual", "colourUsual", "bookUsual", "backUsual", "penUsual", "recordsUsual", "recordUsual"} <= set(red(look(sitting(lambda w, r: {"frame": 33.4})))))
    def test_senseless_runs(self):
        err, sys.stderr = sys.stderr, open(os.devnull, "w")
        try:
            for runs in ("-1", "0"):
                with self.assertRaises(SystemExit) as e: measure.main(["mac", "--runs", runs])
                self.assertEqual(e.exception.code, 2)
        finally: sys.stderr.close(); sys.stderr = err
class Server(unittest.TestCase): # 7
    def ask(self, path, data=None, **headers):
        try: return urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{self.site.server_port}{path}", data=data, headers=headers), timeout=5).status
        except urllib.error.HTTPError as e: return e.code
    def test_only_with_the_key(self):
        heard = []; self.site = serve.start("HEAD", on_post=lambda m: heard.append(m) or {}, key="secret"); self.addCleanup(self.site.server_close); self.addCleanup(self.site.shutdown)
        self.assertEqual(self.site.server_address[0], "127.0.0.1")
        for path in ("/", "/index.html", "/r-wrong-1/", "/r-secre-1/", "/r--1/"): self.assertEqual(self.ask(path), 403, path)
        self.assertEqual(self.ask("/r-secret-1/"), 200); self.assertEqual(self.ask("/favicon.ico", Referer=f"http://127.0.0.1:{self.site.server_port}/r-secret-1/"), 200)
        for path in ("/say", "/say/", "/say/wrong"): self.assertEqual(self.ask(path, b"{}"), 403, path)
        self.assertEqual(self.ask("/say/secret", b"not json"), 400); self.assertEqual(heard, []); self.assertEqual(self.ask("/say/secret", b"{}"), 200)
    def test_picture_names(self):
        class Fake:
            net, taken = "0,0", []
            def picture(self, path): self.taken.append(path); return True
            def turn(self, way): self.taken.append(way); return True
        s = measure.Session(Fake(), {"new": "HEAD"}, 1, 0, "/nowhere"); s.waiting, s.now = "1", ("new", "use"); self.addCleanup(s.sites["new"].server_close); self.addCleanup(s.sites["new"].shutdown)
        for m in ({"picture": "../../x"}, {"picture": "/etc/x"}, {"turn": "over"}, {"result": 3}, {"id": "2", "picture": "book"}, []): s.heard({"id": "1", **m} if isinstance(m, dict) else m)
        self.assertEqual(Fake.taken, []); s.heard({"id": "1", "picture": "book"}); self.assertEqual(Fake.taken, ["/nowhere/new-book.png"])

@unittest.skipUnless(os.environ.get("BROWSER"), "BROWSER=1 breaks the real page in a hidden Chrome")
class RealPage(unittest.TestCase):
    def use(self, script, what="use"):
        """One visit to the site as it is, with a script that breaks something."""
        whole = measure.PATCHES["index.html"]; device = measure.Mac(); measure.PATCHES["index.html"] = lambda t: whole(t).replace("<head>", f"<head><script>{script}</script>", 1)
        try:
            s = measure.Session(device, {"new": "HEAD"}, 1, time.time() + 60, tempfile.gettempdir()); s.visit("new", what, "t", 0); v = s.results[0]; print(what, v["failed"], v["problems"], measure.numbers(v)[0].get("press")); return v
        finally: measure.PATCHES["index.html"] = whole; device.end()
    def test_nothing_broken(self): v = self.use(""); self.assertEqual((v["failed"], v["problems"], v["missing"]), (None, [], []))
    def test_pen_that_answers_once(self):
        self.assertEqual(self.use("let n=0;addEventListener('click',e=>{if(e.target.closest?.('.ms-pen')&&++n==2)e.stopImmediatePropagation()},true)")["problems"], ["the pen did not answer the second time"])
    def test_record_that_stays(self): # The music may stop and start; it is still the same record.
        v = self.use("addEventListener('click',e=>{if(e.target.closest?.('.records__sleeves button:not(.sleeves__step)')){e.stopImmediatePropagation();document.querySelector('.records__toggle')?.click()}},true)"); self.assertIn("the record did not change", v["problems"])
    def test_press_waits_for_the_roll(self):
        v = self.use("", "still"); at = {m[0]: m[1] for m in v["marks"]}; began = next(m[1] for m in v["marks"] if m[0] == "phase" and m[2] == "unroll"); self.assertGreater(at["moves"], began); self.assertEqual(measure.numbers(v)[0]["press"], round(at["moves"] - at["seal"]))
if __name__ == "__main__": unittest.main()
