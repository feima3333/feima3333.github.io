# Wander

From the site directory, with Python Playwright and Google Chrome as for `share-card.py`, run

```sh
python tools/wander.py --short
python tools/wander.py --seed 52841 --rounds 50 --coverage visits.json
python tools/wander.py --seed 52841 --screen ipad --rounds 17 --verbose
```

The short run takes about two or three minutes and visits seven screen sizes three times each. The second command runs 50 rounds **per screen**, enough for every case. To replay a report from iPad round 17, use the third command with the reported seed and round. It repeats the lead-up too. Each screen starts with specific cases, then shuffles the rest. The seed repeats the choices. Frame timing and download races can vary.

Chrome runs headless and muted against a temporary loopback server. It needs working WebGL2. The server reads the working tree, including uncommitted edits. Use `--root ../old` to try a different checkout. Touch and rotation are emulated.

At rest the walk compares the page with a fresh visit at that size, theme and scroll position. On the manuscript it checks the length, pictures, hit targets and samples of the drawing under the controls. **shelf** counts checks where the hidden bookshelf ends exactly at the extra bottom of the page. **other** counts all other problems. Either gives exit status 1. An incomplete trip also fails. With `--verbose` each step, height and resource count is printed. Five strictly increasing counts in comparable states flag possible growth. Chrome counts detached nodes and cached pages too, so the comparisons allow for the number of records seen and documents held.

The optional JSON file lists actions, adjacent pairs, actions during movements and the events by screen and round. Pairs continue across rounds on the same screen. Absent pairs have count zero. A click and the key that caused it are both counted. The long run includes 320 px, simulated 150% text size, motion changes, another tab changing the theme, keyboard use and losing and restoring WebGL. A trip away by address checks visibility and a real back-cache return (`pageshow.persisted`). A reload counts separately. If every attempt reloads, the test reports incomplete.

The player check follows real media calls and titles, including whether each touch player was loaded or started during a trusted tap. Only a real device can confirm Safari's permission, sound and feel.
