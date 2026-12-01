---
layout: ../../layouts/Base.astro
title: "Point of panic: when a handoff isn't a resolution"
tags: [Case study, Conversational AI, Responsible AI, Data analysis]
world: world/
description: How customer language, operational data and cross-functional collaboration challenged the idea that spotting frustration and handing over to a person helps, and shaped a more focused use of AI.
summary: This case shows how I use customer language, operational data and cross-functional collaboration to challenge an initial assumption and shape a more focused use of AI.
---

## The problem

The brief was: *how do we help customers in moments of panic get to their resolution faster?*

But a handoff to a human isn't necessarily a resolution. It's better to change the thinking to: *how can we understand what's causing the distress, and help the customer reach the right resolution?*

## Context

The initial concept considered whether a large language model (LLM) could interpret emotional language and help customers receive the right treatment more quickly. The original design brief described situations such as fraud, lost cards and problems while travelling.

An existing mechanism, called the frustration entity catch, already looked for particular words and phrases associated with frustration.

That gave us a starting point, but it also raised an important question: did recognising frustration and transferring the customer actually improve their experience?

## What the data showed

I started by analysing conversations that had triggered the existing frustration catch. I wanted to understand:

- when frustration appeared in the conversation
- what the customer was trying to do
- whether the system had understood their request
- where the customer was routed
- whether escalation appeared to move them closer to a resolution.

What changed my view was seeing that escalation to a person didn't necessarily mean the customer got help more quickly. Customers could enter a long queue, reach a general support destination and then be transferred to the right department, or wait in a queue only to be told they needed to call about their specific case.

I raised the risk that identifying negative sentiment and handing someone over immediately wouldn't resolve their negative experience if they then waited, or reached the wrong support destination.

I also saw that negative language wasn't always a reaction to the chatbot. Customers could be frustrated about:

- a card or transaction
- a fraud or dispute case
- financial difficulty
- a technical problem
- a migration issue
- a previous interaction.

That suggested two possible angles:

- improve the experience when the existing mechanism had already detected negative sentiment
- find emotionally significant conversations that the existing mechanism might not be catching.

I proposed the first approach, because of a constraint: the LLM could only be used on first-turn utterances, due to cost.

## Building evidence

The data backed this up: first-turn utterances made up **72%** of the frustration entity catch.

I examined customers' language alongside the journey outcome and the underlying subject. Keyword detection alone wasn't enough, because words associated with emotion could appear in neutral or operational contexts. For example, mentioning a debit, or using the word "panicked", could be part of a request about an existing dispute rather than a need for emotional support.

The data showed a mixture of intent classification, returning-customer behaviour, unsuccessful handoffs and abandonment. Some outcomes labelled as unmatched could involve customers being moved through returning-customer logic, rather than the system simply failing to understand them.

## Collaboration

My role was to connect customer-language evidence with the proposed experience. I brought real customer utterances into the discussion, questioned what the classifications represented, and translated the findings into possible journey behaviour.

When examples were being used to explore sentiment scoring, I supplied real customer utterances from the frustration catch.

I also challenged a simple numerical threshold for escalation. Two statements that seemed similar could receive different sentiment scores, while an unclear statement such as "This is so frustrating" didn't reveal what the customer needed.

That helped move the conversation away from finding a universal "frustration score", and towards interpreting sentiment, intent and context together.

## The proposed experience

For the MVP, we proposed adding an AI judgement layer after the existing frustration entity catch, to work out:

1. whether the language showed genuine frustration or a contextual keyword match
2. what the customer was trying to achieve
3. whether more context was needed
4. whether the need could be met in the virtual assistant
5. whether the customer should be transferred to a relevant adviser skill.

The aim was to avoid sending every frustrated customer to a general support queue.

## Decisions and trade-offs

I advocated starting with first-turn frustration because:

- an existing mechanism already identified the initial group of customers
- we had real customer utterances to examine
- frustration was linked to several different underlying customer needs
- the intervention could be placed at a defined point in the journey.

**Balancing speed with certainty.** Asking another question could feel slower than offering a human handoff straight away. But an immediate transfer to the wrong queue could create much more effort for the customer.

## Outcome

The emerging direction prioritised:

- first-turn frustration as the initial scope
- real customer language, rather than generated examples alone
- separating sentiment from the underlying intent
- a bounded AI classification step
- routing to an appropriate virtual assistant journey or adviser skill.

## Reflection

This was the first time I really had to advocate for the direction I thought was best for a use case.

Understanding how the virtual assistant works, and the other factors in how it's structured, helped me work out what the best MVP proposal would be.

This is the kind of problem I want to keep solving: connecting customer language, service data and responsible uses of AI to improve complex journeys, without adding unnecessary effort for customers.
