// What's on the walls of the Bank. Each exhibit is one part of the
// "Point of panic" case study, linked to the matching section of the text version.
//
// side: which wall the exhibit hangs on ('left', 'right' or 'back')
// at:   position along that wall in metres (z for side walls, x for the back wall)

export const caseStudy = {
  title: 'Point of panic',
  path: 'work/point-of-panic/',
};

export const exhibits = [
  {
    id: 'brief',
    title: 'The brief',
    anchor: 'the-problem',
    side: 'left',
    at: 8,
    body:
      "How do we help customers in moments of panic get to their resolution faster? But a handoff to a human isn't necessarily a resolution. So I reframed it: how can we understand what's causing the distress, and help the customer reach the right resolution?",
  },
  {
    id: 'numbers',
    title: 'What the numbers seemed to say',
    anchor: 'what-the-numbers-seemed-to-say',
    side: 'right',
    at: 8,
    body:
      "The virtual assistant appeared to be containing customers who wanted to stop a subscription. But containment only meant the conversation ended without a handoff. It didn't tell us whether they found their subscription, understood their options or prevented another payment.",
  },
  {
    id: 'context',
    title: 'Joining forces',
    anchor: 'context',
    side: 'left',
    at: 2,
    body:
      'The assistant was getting a new entry point inside the Subscription hub in the banking app, so we teamed up with the team behind it. Combining their product knowledge with our conversation data uncovered gaps neither team could see from its own part of the journey.',
  },
  {
    id: 'hidden',
    title: 'The hidden problem',
    anchor: 'the-hidden-problem',
    side: 'right',
    at: 2,
    body:
      "A link to the Subscription hub wasn't always a resolution. Some payments were pending, some subscriptions weren't visible, and blocking a payment isn't the same as cancelling the agreement. A conversation could count as contained while the customer still couldn't stop the payment.",
  },
  {
    id: 'decisions',
    title: 'Design decisions',
    anchor: 'design-decisions',
    side: 'left',
    at: -4,
    body:
      "Let the customer's immediate intent organise the conversation. Work out their situation: is the payment pending, is the subscription visible, can the bank block it? Then make the hidden failure measurable by asking: can you see the subscription? On the non-pending route, 69% couldn't, so they now get a human handoff.",
  },
  {
    id: 'outcome',
    title: 'Outcome',
    anchor: 'outcome',
    side: 'back',
    at: 0,
    large: true,
    stats: [
      { value: '1,972', label: 'fewer calls each month' },
      { value: '71%', label: 'fewer calls after messaging' },
      { value: '79% → 86%', label: 'CSAT' },
      { value: '+2%', label: 'containment (about 22,000 customers)' },
      { value: '−2%', label: 'abandonment' },
    ],
  },
  {
    id: 'reflection',
    title: 'Reflection',
    anchor: 'reflection',
    side: 'right',
    at: -4,
    body:
      "Metrics don't always tell the full story. The most valuable part was collaborating with a team that saw the same journey differently, and being curious enough to ask how the service really works.",
  },
];

// Vault doors for the case studies still to come.
export const comingSoon = [
  { label: 'Case study 2', at: -6 },
  { label: 'Case study 3', at: 6 },
];
