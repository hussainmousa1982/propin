# Propin

Website for Propin, a property lending platform. Each project is one loan, funded by a group of lenders, with first-mortgage security held by a security foundation. Several projects are open at the same time, and each lender chooses where their money goes.

**Status: preview.** All projects, rates and figures are sample data. No investment is open. Licensing and legal approvals come before any real offer.

**Design:** the layout, palette and visual style follow two.inc (navy sections with blue glows, centred headlines, light-blue bands, pill buttons, white cards). The code, copy, diagrams and logo are Propin's own. No two.inc images, logos or text are used.

## What is in the site

- **Open projects:** rating, LTV, return and funding progress for each project. Each one opens a brochure with collateral, timeline, rating factors and risks.
- **Allocation:** allocate to one project at a time, or add several to a basket and split one amount across them (equal, highest return, or best rating).
- **Your allocations:** a running total of what you have allocated and the monthly income it produces.
- **Process:** the five stages of a project (borrower assessment, valuation, campaign launch, allocation and funding, monthly repayment).
- **Rate tool for borrowers:** checks the rate you want against the indicative range for your loan-to-value and term.
- **Ratings:** how the score and grade are set.
- **Project broadcasts:** sign-up for alerts by investor type, budget, property type and minimum rating.
- **FAQ**, light and dark mode, and a mobile menu.

## Files

- `index.html`: the page
- `styles.css`: styles, light and dark
- `data.js`: sample projects, rating weights, rate model and process stages. Edit this file to change content.
- `app.js`: behaviour (basket, allocation, rate tool, alerts)
- `logo.svg`: the logo (concept 1, Stack): an uppercase wordmark with three bricks, in navy and yellow
- `favicon.svg`: the monogram, used as the browser icon
- `brand/`: logo concepts and a concept sheet (`brand/concepts.html`). Earlier concepts are in `brand/previous/`.

## Preview locally

Open `index.html` in a browser, or run a static server from this folder.

```bash
python3 -m http.server 8790
```

Then open http://localhost:8790.

## Before launch

- Set the real minimum allocation per lender (pending legal review).
- Replace the rate model and the 1.5% arrangement fee with approved figures.
- Decide what happens when a loan is not fully allocated by its deadline.
- Connect the alert sign-up and allocations to a backend. Until then, data stays in the browser.
