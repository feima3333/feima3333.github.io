# Render the homepage name and research question as a 1200 × 630 share card.
from pathlib import Path

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 1200, "height": 630})
    page.goto((root / "index.html").as_uri())
    page.evaluate("""() => {
        const name = document.querySelector(".profile__plain");
        const mark = document.createElement("div");
        const question = document.querySelector(".profile__question");
        mark.className = "section-head__ornament";
        mark.textContent = "⁂";
        document.body.replaceChildren(name, mark, question);
    }""")
    page.add_style_tag(content="""
        body {
          height: 100vh;
          padding-bottom: 18px;
          display: grid;
          place-content: center;
          justify-items: center;
          text-align: center;
        }
        body::before {
          content: "";
          position: absolute;
          inset: 0;
          z-index: -1;
          background-image: inherit;
          background-size: inherit;
          opacity: 0.65;
        }
        body::after {
          content: "";
          position: absolute;
          inset: 42px;
          border: 2px solid var(--line);
          outline: 2px solid var(--line-soft);
          outline-offset: 8px;
        }
        .profile__plain { font: 550 128px/1 var(--font-display); }
        .section-head__ornament {
          margin: 26px 0;
          color: var(--accent);
          font-size: 48px;
        }
        .profile__question { margin: 0; width: 570px; font-size: 58px; font-weight: 450; }
    """)
    page.evaluate("document.fonts.ready")
    page.screenshot(path=root / "assets/img/share.jpg", quality=94)
    browser.close()
