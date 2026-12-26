# Render the homepage name as a 1200 × 630 share card.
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
        mark.className = "section-head__ornament";
        mark.textContent = "⁂";
        document.body.replaceChildren(name, mark);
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
          inset: 76px;
          border: 2px solid var(--line);
          outline: 2px solid var(--line-soft);
          outline-offset: 8px;
        }
        .profile__plain { font: 550 140px/1 var(--font-display); }
        .section-head__ornament {
          display: flex;
          align-items: center;
          gap: 28px;
          margin: 42px 0 0;
          color: var(--accent);
          font-size: 48px;
        }
        .section-head__ornament::before,
        .section-head__ornament::after {
          content: "";
          width: 170px;
          border-top: 2px solid var(--line);
        }
    """)
    page.evaluate("document.fonts.ready")
    page.screenshot(path=root / "assets/img/share.jpg", quality=94)
    browser.close()
