// The "Point of panic" case study, printed on seven bank notes.
// Colours are inspired by UK notes (teal £5, orange £10, purple £20, red £50),
// continuing with invented higher values. They are not copies of real notes.
//
// anchor: the matching section of the text version, for the "Text version" link.

export const caseStudy = {
  title: 'Point of panic',
  path: 'work/point-of-panic/',
};

export const notes = [
  {
    id: 'brief',
    value: '5',
    color: '#227a76',
    title: 'The brief',
    anchor: 'the-problem',
    body:
      "How do we help customers in moments of panic get to their resolution faster? But a handoff to a human isn't necessarily a resolution. So I reframed it: how can we understand what's causing the distress, and help the customer reach the right resolution?",
  },
  {
    id: 'numbers',
    value: '10',
    color: '#b5601f',
    title: 'What the numbers seemed to say',
    anchor: 'what-the-numbers-seemed-to-say',
    body:
      "The virtual assistant appeared to be containing customers who wanted to stop a subscription. But containment only meant the conversation ended without a handoff. It didn't tell us whether they found their subscription, understood their options or prevented another payment.",
  },
  {
    id: 'context',
    value: '20',
    color: '#6b4391',
    title: 'Joining forces',
    anchor: 'context',
    body:
      'The assistant was getting a new entry point inside the Subscription hub in the banking app, so we teamed up with the team behind it. Combining their product knowledge with our conversation data uncovered gaps neither team could see from its own part of the journey.',
  },
  {
    id: 'hidden',
    value: '50',
    color: '#b0322a',
    title: 'The hidden problem',
    anchor: 'the-hidden-problem',
    body:
      "A link to the Subscription hub wasn't always a resolution. Some payments were pending, some subscriptions weren't visible, and blocking a payment isn't the same as cancelling the agreement. A conversation could count as contained while the customer still couldn't stop the payment.",
  },
  {
    id: 'decisions',
    value: '100',
    color: '#2f7a45',
    title: 'Design decisions',
    anchor: 'design-decisions',
    body:
      "Let the customer's immediate intent organise the conversation. Work out their situation: is the payment pending, is the subscription visible, can the bank block it? Then make the hidden failure measurable by asking: can you see the subscription? On the non-pending route, 69% couldn't, so they now get a human handoff.",
  },
  {
    id: 'outcome',
    value: '200',
    color: '#25578f',
    title: 'Outcome',
    anchor: 'outcome',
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
    value: '500',
    color: '#94701c',
    title: 'Reflection',
    anchor: 'reflection',
    body:
      "Metrics don't always tell the full story. The most valuable part was collaborating with a team that saw the same journey differently, and being curious enough to ask how the service really works.",
  },
];
