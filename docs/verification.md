# How a change is checked

This site has 3D, touch and sound, and it has to run smoothly on old and new machines. A change that looks right on one computer can still be broken on a phone. This page says what to check before a merge, and how to report it.

| Question | Check |
| --- | --- |
| Does it do what the issue asked? | "Fixed when" was written before the work, and each item is marked passed or failed |
| Is it really better? | The old and the new version are measured side by side, on the same device |
| Did it break something else? | Someone other than the author reads the change and tries it |
| Can we undo it? | The pull request names the commit to go back to |

## Which devices

| | Class | What it shows |
| --- | --- | --- |
| A | A real iPhone | Touch, sound, Safari, a small screen |
| B | A real iPad | A large touch screen that shows more at once. It is not a big iPhone |
| C | A Mac | The first drawing in a desktop browser, which is often the slowest |
| D | A computer with a strong graphics card | The best case. Passing here alone proves little |
| E | A computer with integrated graphics | The weak end of real computers |
| F | A weak device, simulated: processor slowed 4 times, network at 20 and at 1.6 Mbit/s, empty cache | Download order, and what a visitor sees while waiting. It does not show how a real phone draws |

Run only what the change can break.

| Change | Check | Devices |
| --- | --- | --- |
| A typo, a link, one line of text | Open the page once | Any one |
| Layout or style | Before and after pictures, wide and narrow, light and dark | Any computer. A as well if it changes the phone layout |
| Scripts without 3D, touch or sound | The steps from the issue | C, D or E, and A |
| Touch or sound | The same, tried by hand | A, B and one computer |
| Loading or download order | First visit and second visit | A, one computer, and F |
| 3D or animation | Side by side with the live version, first visit included | A, B, C, D and E. F as well if files or their order change |

A class that was needed but not at hand is listed as **not tested**. Touch, sound, loading, 3D and animation are not merged without a real phone: leave the pull request open and say what is missing.

## Measuring

- **Compare old and new in one sitting.** Same device, same browser, same network. Take turns: old, new, old, new, at least three runs each. A number from last week is not a baseline.
- **A small window is not a phone.** Emulation finds layout faults. It does not show how a phone draws, plays sound or answers a finger.
- **Start cold.** Measure the first visit with an empty cache, then a second visit.
- **A local http page can be much slower than the live https site on a phone.** Use it only to compare two versions. Take absolute numbers from the live site.
- **Report the longest pause as well as the frame rate.** One long pause is what people notice, and an average hides it.
- **A tool cannot feel.** Whether a tap needs two tries, or a movement follows the finger, needs a person's hand.

## Reporting

- Give each number with its device, browser, version and number of runs. The form, with made-up numbers: "longest frame after the tap: 40 ms before, 20 ms after, iPhone, Safari, 3 runs each".
- Mark each statement as **measured**, **guess** or **not tested**. A cause is a guess until a test that could have proved it wrong has passed.
- Report what got worse too, and what was tried without success.

## Review

- The reviewer starts from the issue and the change, not from the author's summary, and repeats the main check.
- Findings come in two kinds: **must fix before the merge**, and **can wait**. Those that can wait become issues.
- If nothing is wrong, the reviewer says what was checked.

## Release

1. Raise the version number at the end of the script and style addresses (`?v=`), so that returning visitors get the new files.
2. Merge, then open the live site and repeat the main check there.
3. If something is wrong, go back to the commit named in the pull request first, and look for the cause afterwards.
