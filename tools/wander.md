# Wander

Run from the site directory. You need Python 3.10 or later, Python Playwright, and Google Chrome with WebGL2.

```sh
python -B tools/wander.py --short
python -B tools/wander.py --seed 93451 --rounds 40 --coverage visits.json
python -B tools/wander.py --seed 93451 --screen ipad --rounds 17 --verbose
```

Short mode visits seven screens three times each in about two to three minutes. Forty rounds **per screen** cover the deck. To replay iPad round 17, use the third command with the reported seed. It repeats the lead-up too. The seed repeats choices within this version. Browser timing may vary.

Chrome runs headless and muted. A temporary loopback server reads the working tree, including uncommitted edits. Use `--root ../old` for another checkout. Ctrl+C exits with status 130.

After each return, the walk checks height, scrolling, hit targets and labels against a fresh page at the same size and theme. It also checks focus, body classes, playing records and console errors. The open manuscript gets checks for gaps, obstructions and drawings under the controls. The wide screen makes seven visits, alternating two records. Five increasing counts in comparable states flag possible growth. For retained nodes, compare the same journey with the same number of cached documents and tracks already heard.

**shelf** counts checks where the hidden bookshelf ends at the extra bottom of the page. **other** counts all other problems, including incomplete trips. Either gives exit status 1. The first example of each problem is printed per screen. `--verbose` shows every step and count.

The optional JSON lists observed actions, adjacent pairs, interruptions and events by screen and round. Pairs span rounds on one screen. A key and its resulting click both count. The long run includes keyboard use, 320 px, 150% text, motion and theme changes, graphics loss and recovery, and browser cache returns verified by `pageshow.persisted`.

Touch and rotation are emulated. The walk checks which player starts in a trusted tap. Only hardware can confirm Safari permissions, sound and feel.
