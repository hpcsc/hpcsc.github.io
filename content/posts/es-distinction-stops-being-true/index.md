---
title: "Event Modeling: When a Distinction Stops Being True"
description: "If a system sends three kinds of email, does it need three kinds of delivered? Why a distinction that is real when something is created is often not real later in its life, and what splitting it anyway costs you."
date: 2026-07-22
draft: false
cover: /images/card-default-cover.png
tags:
- event-modeling
- architecture
- eda
categories:
- event-modeling
- architecture
- eda
series: event-sourcing
series_stage: model
series_components:
- arch-event
---

If a system sends three kinds of email, how many kinds of "delivered" does it need?

The instinct is three. Everything else about those messages is already three: three types, three triggers, three code paths.

But delivery does not care which kind of message it was. Building it as though it does leaves you with three near-identical types that never diverge, and a duplicate of every handler that touches them, all to be kept in step forever.

The general rule underneath: a difference that is real when something is created is not automatically real later in its life. Here is how that played out in a support system I worked on.

## Three kinds of message

The system runs customer support conversations over email. A customer writes in, and the system can send three kinds of message back:

1. **An automated reply.** A bot answers the question.
2. **An agent reply.** A human types it.
3. **An information request.** The system asks the customer for something it needs, a receipt or a reference number, before the case can progress.

The system records what happens as a log of facts. A message being composed is a fact. A message being delivered is a fact. A separate process reads that log and builds the conversation view an agent sees on screen.

Those three kinds are genuinely different, and the code says so in every place it can. Each has its own type. Each is triggered by something different: a classification result, a human clicking send, a case needing more detail. Each affects the conversation differently. An automated reply marks the conversation as answered. The other two leave that alone, because a human still needs to look.

Every one of those decisions says the same thing: these are three different kinds. That agreement turns out to be the trap.

## Then delivery tracking arrives

The email provider reports on every message it sends: delivered, bounced, deferred. That belongs on the timeline, so an agent can tell the difference between a message the customer is ignoring and one that never reached them.

Which means recording delivery as a fact too. How many kinds of delivery fact? The question is small enough to answer without noticing you answered it.

## The tempting answer

Give each kind its own delivery type. An automated reply delivered, an agent reply delivered, an information request delivered.

This is where the agreement becomes misleading. Everything else in the system distinguishes these three kinds, so surely this should too. Matching what is around you is usually a good instinct, and here it looks like plain consistency.

Carried through, it gives every kind its own private track:

```mermaid
graph LR
    A1["AutoReplyDrafted"] --> D1["AutoReplyDelivered"]
    A2["AgentReplyDrafted"] --> D2["AgentReplyDelivered"]
    A3["InfoRequestDrafted"] --> D3["InfoRequestDelivered"]

    style A1 fill:#f5a623,stroke:#d79b00,color:#333
    style A2 fill:#f5a623,stroke:#d79b00,color:#333
    style A3 fill:#f5a623,stroke:#d79b00,color:#333
    style D1 fill:#f5a623,stroke:#d0021b,stroke-width:3px,color:#333
    style D2 fill:#f5a623,stroke:#d0021b,stroke-width:3px,color:#333
    style D3 fill:#f5a623,stroke:#d0021b,stroke-width:3px,color:#333
```

Look at the right-hand column. Three types, same fields, same handling, forever. And every new kind of outgoing message would force the split again.

## Ask at each stage, not once

The three kinds differ **in intent**. A reply answers the customer and closes a loop. An information request asks the customer for something and opens one. Different purpose, different trigger, different effect on the conversation. That difference is real at the moment the message is composed, which is why three separate types there is correct.

Delivery is a different question. "Did this email reach the recipient?" does not vary by intent. The answer means the same thing, arrives the same way, and gets handled the same way whether the message answered a question or asked one. Delivery is a fact about the transport, not about what the message was for.

So the right shape is asymmetric. The kinds stay separate where they differ, and converge where they do not:

```mermaid
graph LR
    A1["AutoReplyDrafted"] --> D["EmailDelivered"]
    A2["AgentReplyDrafted"] --> D
    A3["InfoRequestDrafted"] --> D

    style A1 fill:#f5a623,stroke:#d79b00,color:#333
    style A2 fill:#f5a623,stroke:#d79b00,color:#333
    style A3 fill:#f5a623,stroke:#d79b00,color:#333
    style D fill:#f5a623,stroke:#7ed321,stroke-width:3px,color:#333
```

Three types where intent differs. One where it does not.

That asymmetry looks like an inconsistency. It is not. It is the model reporting accurately that a distinction real at one stage is not real at the next.

**A test you can apply.** Ask two things about the fact, not one.

*Can whatever produces the fact even see the distinction?* Delivery is reported by the email provider, and the provider has no idea whether it just sent a bot's answer or a human's. Your intent taxonomy is invisible to it. So the three delivered types are not merely unlikely to diverge. Nothing upstream is capable of making them differ.

*Does anything that consumes the fact act differently because of it?* All three outcomes land in the same place and do the same job: mark a row on the timeline so an agent can see the message arrived. Nothing reading them branches on which kind of message it was.

Split if either answer is yes. One type only when both are no.

Both questions beat asking whether the types will ever diverge, because nobody can answer that one. Ask instead what would have to supply the difference, upstream or downstream, and look to see whether it exists.

When the test does not settle it, the two mistakes are not equally expensive. The better-known one is forcing genuinely different scenarios into a single type because they look similar. This is its mirror image: one fact, split along a boundary borrowed from an earlier stage. It is also the costlier of the two.

In an append-only log, three types you regret are permanent: every projection handles all three forever, even after you add a unified fourth. One type you regret is cheap. You start emitting specific types from that point on, and the history stays readable.

Merging also loses nothing, on one condition: the delivery fact has to be keyed at the level of the individual send. Given that, its identifier leads back to exactly one drafted event, which carries the intent. Intent stays derivable. You are declining to store it twice, not throwing it away.

Get that key wrong and merging does lose something. Suppose the delivery fact instead identifies the thread, or the inbound message being answered. Several sends share that identifier, so one delivery outcome now points at three drafted events with nothing to say which of them arrived. Intent stops being derivable and the timeline cannot mark the right row. This is an easy mistake. The shared identifier is usually the one already at hand when the fact is recorded, and nothing looks wrong until something downstream needs to tell two sends apart.

So when you cannot decide, start with one type, keyed per send.

## One type is not the same as one owner

How many types is the second question. The first is which thing in the model owns the fact.

Two different parts of a system can both send email, a campaign engine and a support conversation. The right answer there can be two delivery types with identical field lists, one owned by each, rather than a single type shared between them. That is not the duplication the first diagram warned about. Three types on one timeline never diverge and never have separate lives. Two owners with the same field list have different neighbours, and the neighbours are the whole point.

Ownership buys two things that a single free-floating delivery record gives up. **Order:** a delivery fact kept in the same history as the send it belongs to always follows that send, so nothing has to reconcile two independent histories that may arrive in either order. **Enforcement:** an owner can reject a delivery for a send it never made, because it knows what it sent. A record belonging to nobody knows neither.

So deduplicate what genuinely repeats: parsing the provider's payload, translating its vocabulary into your outcomes, the idempotency key. Let each owner keep its own fact. Duplicated logic rots. A duplicated field list does not.

## A distinction that does survive

Not every difference collapses downstream, and there are two separate ways one survives.

**The producer can see it.** Email and SMS arrive from different providers, with different failure modes and different delivery semantics, so separate delivery types there are a genuine split. Change the channel and you change who reports the fact and what they are able to report. Change the intent and you change neither.

**Something downstream acts on it.** Marketing and transactional email go out through the same provider, over the same webhook, with the same failure modes. That provider can no more tell a campaign from a password reset than it can tell a bot's reply from a human's, so the first question says merge. The second says don't. Marketing delivery feeds campaign reporting, open-rate baselines, list hygiene and sender reputation. Transactional delivery answers "did this person actually get their reset link", where a failure means re-sending or escalating right away. Merge them and your campaign numbers quietly start counting password resets, while every consumer that only ever wanted one of the two populations has to filter for it forever.

This second kind is the easier one to miss. The instinct that catches the first, checking who reports the fact, returns nothing here. The two sends are indistinguishable at the moment of observation and divergent in everything that happens next.

| Distinction | Producer sees it? | Consumers act differently? | Verdict |
| -- | -- | -- | -- |
| Three kinds of message in one conversation | No | No | One type |
| Email vs SMS | Yes | Yes | Split |
| Marketing vs transactional email | No | Yes | Split |

All three rows are the test working, not exceptions to it. The rule is not "never split delivery". It is "check whether anything, upstream or downstream, can actually make this fact differ", and sometimes the answer is yes.

## The takeaway

When you introduce a type distinction, decide how far down the lifecycle it travels. It usually does not travel all the way. Intent matters at creation. Transport does not care about intent. Billing is its own stage again, with its own answer.

Ask two questions at every stage. Can whatever produces the fact here even see the distinction? Does anything that consumes it act differently because of it? Where both answers are no, one type is right, keyed so that it still says which particular thing it happened to.
