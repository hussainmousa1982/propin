/* Propin preview data. Every project, rate and figure here is a placeholder for review.
   Loaded as a plain script, so the site also works when index.html is opened directly. */
window.BRIX_DATA = {
  config: {
    asOf: '2026-12-04',      // date the sample figures are stated for
    minTicket: 1000,         // placeholder minimum per lender per project, pending legal review
    ticketStep: 500,         // allocations move in steps of this amount
    maxLtv: 0.8,             // loan capped at 80% of the valuation
    arrangementFee: 0.015    // assumed borrower arrangement fee, to be confirmed
  },

  // Weights used for the project rating (sum to 100).
  weights: {
    collateral: { label: 'Collateral and LTV', weight: 35 },
    valuation:  { label: 'Valuation quality', weight: 15 },
    borrower:   { label: 'Borrower track record', weight: 25 },
    exit:       { label: 'Exit and repayment plan', weight: 15 },
    market:     { label: 'Location and market', weight: 10 }
  },

  // Illustrative borrower rate model. Replace with approved pricing before launch.
  rateModel: {
    base: 8.25,        // residential, LTV up to 60%, term up to 12 months
    band: 0.5,         // indicative range is the rate plus or minus this amount
    commercial: 0.5,   // added for commercial property
    ltvSteps: [
      { upTo: 0.6, add: 0 },
      { upTo: 0.7, add: 0.5 },
      { upTo: 0.8, add: 1.0 }
    ],
    termSteps: [
      { upTo: 12, add: 0 },
      { upTo: 24, add: 0.25 },
      { upTo: 36, add: 0.5 }
    ]
  },

  types: ['Residential', 'Commercial', 'Renovation'],

  // Several projects are open at the same time. Lenders choose where their money goes.
  projects: [
    {
      id: 'herengracht',
      name: 'Herengracht refurbishment',
      city: 'Amsterdam',
      type: 'Residential',
      summary: 'Refurbishment of a canal house split into four rental units. The borrower has completed two similar projects in Amsterdam.',
      value: 1500000, forcedSale: 1260000, loan: 1200000,
      rate: 8.0, termMonths: 18,
      funded: 744000, deadline: '2027-01-15',
      valuation: { date: '2026-11-20', valuer: 'Independent registered valuer' },
      scores: { collateral: 78, valuation: 80, borrower: 70, exit: 72, market: 76 },
      risks: [
        'Refurbishment costs above budget',
        'Rental income below plan while works are under way',
        'Sale below valuation if the loan has to be enforced'
      ]
    },
    {
      id: 'maas-office',
      name: 'Maas office conversion',
      city: 'Rotterdam',
      type: 'Commercial',
      summary: 'Conversion of a vacant office building into 22 small offices, with one tenant already committed to 40% of the space.',
      value: 1140000, forcedSale: 950000, loan: 855000,
      rate: 7.2, termMonths: 12,
      funded: 300000, deadline: '2027-01-08',
      valuation: { date: '2026-11-12', valuer: 'Independent registered valuer' },
      scores: { collateral: 86, valuation: 84, borrower: 78, exit: 80, market: 74 },
      risks: [
        'Tenant demand for small offices falls',
        'Conversion cost overruns',
        'Commercial property is harder to sell in a downturn'
      ]
    },
    {
      id: 'oudegracht',
      name: 'Oudegracht new build',
      city: 'Utrecht',
      type: 'Residential',
      summary: 'Six new apartments on a finished plot. Construction is complete and the units are being let.',
      value: 2500000, forcedSale: 2050000, loan: 2000000,
      rate: 8.8, termMonths: 24,
      funded: 2000000, deadline: '2026-10-30',
      valuation: { date: '2026-08-18', valuer: 'Independent registered valuer' },
      scores: { collateral: 74, valuation: 72, borrower: 68, exit: 70, market: 76 },
      risks: [
        'Letting slower than planned',
        'Sale below valuation if the loan has to be enforced',
        'Construction defects found after handover'
      ]
    },
    {
      id: 'eindhoven-reno',
      name: 'Eindhoven renovation',
      city: 'Eindhoven',
      type: 'Renovation',
      summary: 'Renovation of three family homes before resale. The builder works on a fixed-price contract.',
      value: 900000, forcedSale: 800000, loan: 630000,
      rate: 8.4, termMonths: 12,
      funded: 210000, deadline: '2027-01-22',
      valuation: { date: '2026-11-27', valuer: 'Independent registered valuer' },
      scores: { collateral: 80, valuation: 76, borrower: 72, exit: 74, market: 68 },
      risks: [
        'Sale delayed past the 12-month term',
        'Builder fails to finish on time',
        'Sale price below the renovated valuation'
      ]
    },
    {
      id: 'den-haag-mixed',
      name: 'Den Haag mixed-use',
      city: 'Den Haag',
      type: 'Commercial',
      summary: 'Ground-floor retail with eight apartments above. The retail space is already let to a tenant on a long lease.',
      value: 2000000, forcedSale: 1700000, loan: 1500000,
      rate: 7.6, termMonths: 24,
      funded: 1050000, deadline: '2026-12-18',
      valuation: { date: '2026-10-29', valuer: 'Independent registered valuer' },
      scores: { collateral: 86, valuation: 84, borrower: 80, exit: 76, market: 72 },
      risks: [
        'Retail tenant leaves before the lease ends',
        'Sale below valuation if the loan has to be enforced',
        'Mixed-use buildings can take longer to sell'
      ]
    }
  ],

  // The five stages every project goes through. Owners and timings are targets.
  stages: [
    {
      short: 'Borrower assessment',
      title: 'Borrower assessment',
      owner: 'Propin credit team',
      target: '5 to 10 working days',
      what: 'We check who the borrower is and whether the project can repay. Identity and source-of-funds checks come first. Then we review the borrower’s track record, the project plan, the budget, the exit plan and existing debts.',
      provides: ['ID and company documents', 'Track record and past projects', 'Project plan, budget and timeline', 'Exit or repayment plan'],
      sees: ['Nothing until launch. Rejected applications are not published.', 'At launch: the rating and the reasons behind it.']
    },
    {
      short: 'Valuation',
      title: 'Valuation',
      owner: 'Independent registered valuer',
      target: 'About 10 working days',
      what: 'A valuer chosen by Propin, not by the borrower, values the property and estimates a forced-sale value. The loan is capped at 80% of the lower of the valuation and the purchase price.',
      provides: ['Access to the property', 'Purchase contract or price', 'Plans and costs for any works'],
      sees: ['Valuer name and date', 'Market value and forced-sale estimate', 'Loan-to-value and buffer']
    },
    {
      short: 'Campaign launch',
      title: 'Campaign launch',
      owner: 'Propin',
      target: '14 to 21 days open',
      what: 'The project is published with its rating, brochure and risks. Several projects can be open at once, and each lender chooses where to put their money. If a loan is not fully allocated by the deadline, the rule for that project is published before launch.',
      provides: ['Signed term sheet', 'Approved brochure'],
      sees: ['Rating, brochure and risk section', 'Live allocation progress', 'Monthly income for each amount']
    },
    {
      short: 'Allocation and funding',
      title: 'Allocation and funding',
      owner: 'Lenders, security foundation, notary',
      target: 'About 10 working days after full allocation',
      what: 'Each lender’s share is confirmed. The security foundation takes the first mortgage on behalf of all lenders on that loan. A civil-law notary holds the funds and releases them to the borrower once the mortgage is registered.',
      provides: ['Notary and mortgage documents', 'Property insurance'],
      sees: ['Confirmation of your share', 'Mortgage registration date', 'Date of the first payment']
    },
    {
      short: 'Monthly repayment',
      title: 'Monthly repayment',
      owner: 'Propin (servicing) and the borrower',
      target: 'Monthly, until the end of the term',
      what: 'The borrower pays interest every month through Propin. Propin passes it on to lenders in proportion to their share and keeps the gap between the borrower rate and the lender return. The principal is repaid at the end of the term.',
      provides: ['Monthly interest payment', 'Repayment at the end of the term'],
      sees: ['Each payment received', 'Monthly statement', 'Arrears and defaults for each project']
    }
  ]
};
