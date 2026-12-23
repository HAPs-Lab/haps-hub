# 0012. Bright colours, icons and less text

- **Date:** 2026-12-23
- **Status:** Accepted (first pass; to be refined once most apps work). Builds on [0011](0011-warm-light-design.md).

## Decision

Keep the warm light paper, grain and frosted glass of 0011, and make the Hub easier to use at a glance:

- **Each app has one colour and one icon**, set in `core/ui/looks.ts`. Red is kept for denying, deleting and unlinking.
- **Colours are vibrant, like a sunny spring day**, neither pastel nor heavy, and always carry dark
  text of the same hue. `tokens.css` sets one fill per colour; hover, pale, border, icon and text
  shades follow from it by formula.
- **Home shows square tiles**: icon and name, no descriptions. Apps not built yet are under "Coming soon".
- **Buttons and icons before text links.** Icon-only buttons always have a name for screen readers and a tooltip.
- **Lists of cards instead of tables**: a picture, a name, one short line, small marks. Details open on demand.
- **History reads as a log**; quick edits happen in pop-up windows; long forms keep their own page.
- **Little text**: hints only where a mistake is easy to make.
- **Short, quiet motion** for things that open, close or arrive; none for people who ask their device for less motion.
- **The logo is a solid house** in one colour, with a notch for the door (`core/design/logo.ts`).

### Lining things up

Every size comes from a few shared measures in `tokens.css`:

- one height for buttons, inputs and filters (`--control`), and a smaller one (`--control-sm`);
- one icon column (`--lead`) and gap (`--gap`), so text starts at the same place in every card;
- one inner margin for cards and rows (`--card-pad`), and one page width for every page;
- three corner sizes and six text sizes.

What is always visible does not move or change size when a section opens, a choice changes or a page switches to editing.

## Consequences

- New apps pick a tone and an icon, and build screens from `core/ui` instead of their own styles.
- Text has a contrast of at least 4.5:1 on every colour, and icons at least 3:1 on paper.
- Large data sets (Sample Bank) may still need a compact table view for comparing many values; it will be an option, not the first thing people see.
