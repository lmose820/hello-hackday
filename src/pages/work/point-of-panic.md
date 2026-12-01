---
layout: ../../layouts/Base.astro
title: 'Point of panic: when "contained" didn''t mean resolved'
tags: [Case study, Conversational AI, Banking, Data analysis]
world: world/
description: How customer language, operational data and cross-functional collaboration reshaped a virtual assistant journey for customers trying to stop a subscription payment.
summary: This case shows how I use customer language, operational data and cross-functional collaboration to challenge an initial assumption and shape a more focused use of AI.
---

## The problem

The brief was: *how do we help customers in moments of panic get to their resolution faster?*

But a handoff to a human isn't necessarily a resolution. So I reframed the question: *how can we understand what's causing the distress, and help the customer reach the right resolution?*

## What the numbers seemed to say

The virtual assistant appeared to be successfully containing customers who wanted to stop a subscription.

But containment only told us that the conversation had ended without a handoff. It didn't tell us whether the customer had found their subscription, understood their options or prevented another payment.

## Context

The virtual assistant was getting a new entry point inside the Subscription hub in the banking app, so we joined forces with the team responsible for the hub. From them I learned:

- how subscriptions are displayed in the app
- when subscriptions become visible to customers
- which subscriptions can be blocked and which can be cancelled
- how subscriptions are identified behind the scenes
- how pending payments affect what we can do
- where data limitations stopped customers from completing the task themselves.

That was the turning point. By combining their product knowledge with our conversation data, we uncovered gaps that neither team could see from its own part of the journey.

## The hidden problem

Sending customers a link to the Subscription hub wasn't necessarily a resolution. Some payments were still pending, some subscriptions weren't visible in the hub, and blocking a future payment wasn't the same as cancelling the underlying agreement.

If the subscription wasn't visible, the virtual assistant could record the conversation as contained while the customer was still unable to stop the payment.

| Measure | What it meant |
|---|---|
| **Conversation success** | The customer left the virtual assistant without a handoff. |
| **Customer success** | The customer was able to stop or manage the subscription payment they cared about. |

## Design decisions

**Let the customer's immediate intent organise the conversation.** With some retailers, cancelling has to be done directly with the retailer, while the bank can help by blocking payments. There were concerns about risk and regulatory obligations, but I advocated for the user: if someone wants to know how to cancel, and that can only be done with the retailer, then that's the answer we should give.

**Identify the customer's situation.** I designed the cancel-payment journey to work out:

- whether a payment was pending
- whether the subscription was visible in the Subscription hub
- whether the bank could block it.

I added clearer language that helped customers recognise their situation and choose the right next step.

**Make the hidden failure measurable.** Previously, the link to the Subscription hub was the end of the journey. I added a question after it: could they see the subscription they were talking about? On the route for payments that weren't pending, we found that 69% of customers couldn't.

So we added a handoff for those customers, letting a human agent help with the cancellation or payment block they couldn't do themselves.

## Outcome

- **1,972** fewer calls each month
- **71%** fewer calls after messaging
- **2%** increase in containment (about 22,000 customers)
- **2%** reduction in abandonment
- **CSAT up from 79% to 86%**

| Stage | Calls per week |
|---|---|
| Before the changes | 659 (0.20%) |
| First design change | 508 (0.14%) |
| Second iteration | Under 200 (0.05%) |

## Reflection

This work showed me that metrics don't always tell the full story. The most valuable part of the project was the collaboration between teams with different views of the same journey. The Subscriptions team explained how their world worked, including its technical constraints.

I was extremely curious about how to design for the new entry point, and that curiosity let me ask questions that revealed how the service works in practice. Once I had that background knowledge, I could apply it to other journeys in the virtual assistant that already talk about subscriptions.
