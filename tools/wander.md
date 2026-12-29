# Wander

From the site directory, with Python Playwright and Google Chrome as for `share-card.py`, run

```sh
python tools/wander.py --short
python tools/wander.py --seed 52841 --rounds 50
python tools/wander.py --seed 52841 --screen ipad --rounds 17 --verbose
```

The short run takes about two or three minutes and visits seven screen sizes three times each. The second command runs 50 rounds **per screen**. To replay a report from iPad round 17, use the third command with the reported seed and round. It repeats the lead-up too. The first two trips on each screen cover specific cases, then the order is shuffled. The seed repeats the choices. Frame timing and download races can vary.

Chrome runs headless and muted against a temporary loopback server. It needs working WebGL2. The server reads the working tree, including uncommitted edits. Use `--root ../old` to try a different checkout. Touch and rotation are emulated.

Each check compares the resting page with a fresh visit at that size, theme and scroll position. **shelf** counts checks where the hidden bookshelf ends exactly at the extra bottom of the page. **other** counts all other problems. Either gives exit status 1. An incomplete trip also fails. With `--verbose` every action, height and resource count is printed. Five strictly increasing counts in comparable states flag possible growth. Chrome also counts detached nodes, so those are compared after the same number of different records.

The player check follows real media calls and titles, including whether each touch player was loaded or started during a trusted tap. Only a real device can confirm Safari's permission, sound and feel.
