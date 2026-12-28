# Working on this repository

- Start from the latest `main`. More than one tool edits this repository.
- Open an issue first, unless the change is tiny (a typo, a link, one line of text). One issue is one problem or one task, and says what counts as done before the work starts.
- One pull request per release. It closes its issues and follows the pull request template.
- Fix only what the issue names. Anything else you find becomes a new issue.
- A bug fix shows the same example before and after.
- Check the change as [docs/verification.md](docs/verification.md) says, and write down what was measured, what is a guess and what was not tested.
- Someone other than the author reviews every change before its pull request is opened. Only a typo, a link or one line of text that keeps its meaning needs no review.
  - Code, and everything not named in the next line: a different AI tool than the one that made the change, or another person.
  - A few lines of documentation: a fresh session of the same AI tool is enough, if it took no part in the work and is shown only the issue, the change and what to check.
- Write the commit to go back to in every pull request.
- Keep keys, private notes and personal data out of issues, pull requests and commits.

## Write in plain words

Someone who has never seen the code should understand an issue or a pull request after one reading.

- Say first what is wrong or what changed, as a visitor would see it.
- Use short sentences and everyday words. Leave out file and function names unless the reader needs them.
- Do not defend the work. No disclaimers, no list of everything that was considered. What was not tested gets one sentence.
- Keep the checks strict and the text short. Long evidence goes in the folded part.
- If the text still reads like a report, someone else rewrites it before it is posted. The numbers stay as they are.

| Hard to read | Plain |
| --- | --- |
| On touch input the shelf's upgrade from the static fallback is gated on completion of the ledge colour transition. No claim is made about other devices, and results may vary with network and thermal state. | On a phone, the bookshelf stays a flat picture until the ledge has its colour. That takes about 5 seconds. Not tested on an iPad. |

## Who merges

| Merge without asking | Ask the site's owner first |
| --- | --- |
| Bug fixes, typos | The words on the site, other than a typo |
| Faster loading or drawing, download order | How something looks, moves or sounds |
| Internal tidying, tests, documentation | A feature added or removed |
| | Speed gained by giving up something a visitor can see or hear |
| | Changes to these rules, and anything you are unsure about |

The left column holds only when the change has been reviewed (where a review is needed), measured where [docs/verification.md](docs/verification.md) asks for it, and looks and feels the same as before. If one pull request has something from each column, ask first.
