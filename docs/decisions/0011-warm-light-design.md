# 0011. One warm light theme, sharing GAPS Globe's design language

Status: accepted (December 2026)

**Decision.** The Hub and every app use one light theme on a warm off-white
background (`#f6f2ea`), not GAPS Globe's dark space theme, and there is no dark mode.
They keep GAPS Globe's design language:

- **Fonts:** IBM Plex Sans (text), IBM Plex Mono (codes and values), Space Grotesk (headings).
- **Shapes:** cards and tiles with rounded corners (10 to 22 px) and soft, warm, layered shadows.
- **Materials:** frosted-glass panels (translucent cream with a background blur) for
  the header, cards, tiles and dialogs. A subtle paper grain over the page, and two soft
  teal and amber washes behind the glass.
- **Highlights:** GAPS Globe's colours where they make sense, adjusted to stay
  readable on a light background.
  - Deep teal `#0e3b4a` for primary buttons.
  - Teal `#1a8a7a` for focus and active states, and the bright teal `#3fd9c4` for
    glows and decoration only.
  - Amber `#f2c14e` for "Needs review".
  - Orange-red `#e4572e` for errors.

**Why.** The Hub is used for long data-entry sessions in the lab and office, where a
light, warm page is easier to read than a dark one. Keeping the fonts, shapes and
highlight colours makes the Hub and GAPS Globe still feel like one family.

**Consequences.**

- **Where the theme lives:** all colours are tokens in `core/design/tokens.css`.
  Apps use the semantic names (`--color-text`, `--color-primary`...) and the shared
  `hh-` classes, never raw colours.
- **Contrast:**
  - Text and muted text: at least 4.5:1, on the page and on glass.
  - Form-control borders and focus rings: at least 3:1.
  - The bright teal and decorative borders are never used for text.
- **Fallbacks:** browsers without blur, and people who ask their system for reduced
  transparency, get solid cream panels. Windows high-contrast mode gets real borders
  and no grain.
- **Supersedes:** the light and dark colours set at the start of the Foundation.

Browsers and the Dark Reader extension are asked not to darken the pages (December 2026): the colours
carry meaning, and automatic dark versions spoil them. This is set once, in `core/vite/app.ts`. Other
extensions of that kind may ignore it.
