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
    id: 'context',
    value: '10',
    color: '#b5601f',
    title: 'Context',
    anchor: 'context',
    body:
      'Could an LLM interpret emotional language and get customers the right treatment faster, for fraud, lost cards or problems while travelling? An existing "frustration catch" already spotted certain words and phrases. But did recognising frustration and transferring the customer actually improve their experience?',
  },
  {
    id: 'data',
    value: '20',
    color: '#6b4391',
    title: 'What the data showed',
    anchor: 'what-the-data-showed',
    body:
      "Escalating to a person didn't always mean faster help. Customers could wait in a long queue, reach general support, then be transferred again or told to call. And negative language often wasn't about the chatbot at all, but a card, a dispute, financial difficulty or a technical problem.",
  },
  {
    id: 'evidence',
    value: '50',
    color: '#b0322a',
    title: 'Building evidence',
    anchor: 'building-evidence',
    body:
      'First-turn utterances made up 72% of the frustration catch, and the LLM could only be used on the first turn because of cost. Keywords alone weren\'t enough: mentioning a debit, or the word "panicked", could be part of a routine request about an existing dispute.',
  },
  {
    id: 'collaboration',
    value: '100',
    color: '#2f7a45',
    title: 'Collaboration',
    anchor: 'collaboration',
    body:
      'I brought real customer utterances into the discussion and challenged a single score for escalation: similar statements could score differently, and "This is so frustrating" doesn\'t say what someone needs. We moved from a universal frustration score to reading sentiment, intent and context together.',
  },
  {
    id: 'proposal',
    value: '200',
    color: '#25578f',
    title: 'The proposed experience',
    anchor: 'the-proposed-experience',
    body:
      'An AI judgement layer after the frustration catch: is this genuine frustration or a keyword match? What is the customer trying to do? Is more context needed? Can the assistant help, or should they go to the right adviser? Another question can feel slower, but the wrong queue costs far more effort.',
  },
  {
    id: 'outcome',
    value: '500',
    color: '#94701c',
    title: 'Outcome and reflection',
    anchor: 'outcome',
    body:
      'The direction: start with first-turn frustration, use real customer language, keep sentiment separate from intent, add a bounded AI step, and route to the right journey or adviser. It was the first time I really had to advocate for a direction, and it\'s the kind of problem I want to keep solving.',
  },
];
