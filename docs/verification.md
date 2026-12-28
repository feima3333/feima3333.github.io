# How a change is checked

This site has 3D, touch and sound, and it has to run smoothly on old and new machines. A change that looks right on one computer can still be broken on a phone. This page says what to check before a merge, and how to report it.

| Question | Check |
| --- | --- |
| Does it do what the issue asked? | "Fixed when" was written before the work, and each item is marked passed or failed |
| Is it really better? | The old and the new version are measured side by side, on the same device |
| Did it break something else? | Someone other than the author reads the change and tries it |
| Can we undo it? | The pull request names the commit to go back to |

## Which devices

**Two by default: one phone and one computer.** At present these are an iPhone and a Mac. If a change does well on both, and it is of the kind that [needs no asking](../AGENTS.md#who-merges), it can go live.

Add another device only when the change touches what that device is there for.

| Device | Add it when the change touches |
| --- | --- |
| A real iPad | The tablet layout, or what only a large touch screen does |
| A computer with a strong graphics card | Drawing that only strong cards get |
| A computer with integrated graphics | The lighter drawing made for weak cards |
| A weak device, simulated: slowed processor, slow network, empty cache | Lowest priority. Run it when there is time. It never holds up a release |

| Change | Check | Devices |
| --- | --- | --- |
| A typo, a link, one line of text | Open the page once | Any one |
| Layout or style | Before and after pictures, wide and narrow, light and dark | The computer, and the phone if its layout changes |
| Scripts, touch, sound, loading, 3D or animation | The steps from the issue, side by side with the live version, first visit included. Touch and sound are tried by hand | The phone and the computer |

Touch, sound, loading, 3D and animation are not merged without a real phone: leave the pull request open and say what is missing. Any other device that was needed but not at hand is listed as **not tested**.

## Measuring

- **Compare old and new in one sitting.** Same device, same browser, same network. Take turns: old, new, old, new, at least three runs each. A number from last week is not a baseline.
- **A small window is not a phone.** Emulation finds layout faults. It does not show how a phone draws, plays sound or answers a finger.
- **Start cold.** Measure the first visit with an empty cache, then a second visit.
- **A local http page can be much slower than the live https site on a phone.** Use it only to compare two versions. Take absolute numbers from the live site.
- **Report the longest pause as well as the frame rate.** One long pause is what people notice, and an average hides it.
- **One command does the measuring.** `tools/measure/measure.py mac`, `iphone` or `simulator` runs the same steps on both versions, by turns, and makes one page of results with everything that got worse in red. The limits are in `tools/measure/limits.json`. The simulator checks layout and turning the screen, not smoothness. On an iPhone it does not mark a shelf that is less than about 1 second slower as red; the results page lists what it cannot see.
- **A tool cannot feel.** Whether a tap needs two tries, or a movement follows the finger, needs a person's hand.

## Reporting

- Give each number with its device, browser, version and number of runs. The form, with made-up numbers: "longest frame after the tap: 40 ms before, 20 ms after, iPhone, Safari, 3 runs each".
- Mark each statement as **measured**, **guess** or **not tested**. A cause is a guess until a test that could have proved it wrong has passed.
- Report what got worse too, and what was tried without success.

## Review

- The review is finished before the pull request is opened. If the change is edited after that, the reviewer looks at the edit too.
- The reviewer starts from the issue and the change, not from the author's summary, and repeats the main check as far as the devices at hand allow.
- Findings come in two kinds: **must fix before the pull request is opened** (or, for a later edit, before the merge), and **can wait**. Those that can wait become issues.
- If nothing is wrong, the reviewer says what was checked.

## Release

1. Raise the version number at the end of the script and style addresses (`?v=`), so that returning visitors get the new files.
2. Merge, then open the live site and repeat the main check there.
3. If something is wrong, go back to the commit named in the pull request first, and look for the cause afterwards.
