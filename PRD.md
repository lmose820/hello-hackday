# PRD: Personal brand site (hello-hackday)

## Problem and outcome

**Problem.** A CV or LinkedIn profile lists my roles, but it can't show *how* I think, my design taste, or that my curiosity has taken me into building things myself.

**Outcome.** A site that shows how I think as a conversation designer, systems thinker and analytical mind. It is something I built myself that explains my thinking and design taste. The build is part of the proof.

## Audience

Each part of the site is designed for a specific audience:

| Audience | What they need | Where it's served |
|---|---|---|
| **Recruiters** (and agencies, freelance clients) | Who I am and what I do, fast | The 10-second front door |
| **Conversational AI design leads** (and in-house hiring managers) | Depth: how I approach problems, structure information and lead change | The 3D worlds and their text versions |
| **Recruiters and design leads** wanting proof from others | What colleagues say about working with me | The Billboards and its text version |
| **Personal AI agents** searching for someone | A clean, accurate, machine-readable profile | CV-lite profile, `llms.txt`, structured data |

## Main user journey

1. **Front door (10 seconds).** A visitor sees who I am, what I do, the case-study headlines, a line of colleague feedback and a LinkedIn button.
2. **Enter the world.** Visitors who want more can explore a full-page 3D neighbourhood at their own pace. It feels like a dream painted in oils: realistic buildings in thick, swirling brushstrokes, mostly white and pale blue-grey with streaks of yellow, deep blue and peach. Visitors drift as a glowing, see-through figure among other ghostly people, and places fade softly into one another. There's no guide character and no script.
   - **The Bank** (an invented bank) holds my case studies. Inside are cashiers at a counter, a queue and a waiting area full of people. At the cashier, visitors are handed money: each case study is printed on seven pretend bank notes, shown in close-up with back and next arrows. The notes are clearly not real money (no real designs, portraits or wording, and marked "not legal tender"). It launches with one case study ("Point of panic"), with up to two more to follow.
   - **The Doughnut Shop** holds one story about bringing in a new process, where the real challenge turned out to be changing behaviour inside the team, not the external users. Inside are a baker, a menu board, the day's delivery route and drivers waiting. At the counter, visitors are handed a dozen doughnuts with sprinkles; each doughnut tells one part of the story, printed inside the box lid.
   - **The Billboards** stand on the street and show three real quotes from colleagues, large enough to read; the camera turns to face each one as visitors come close. The quotes are anonymous, with no names or employers shown.
3. **Contact.** LinkedIn is reachable from every page and every world.
4. **Agents.** AI agents read a plain CV-lite profile, `llms.txt` and standard structured data.

## Release 1: everything ships together

- The 10-second front door
- All three worlds: the Bank (1 case study at launch), the Doughnut Shop (1 story) and the Billboards (colleague feedback)
- A text version of every case study, the story and the feedback
- The agent-readable CV-lite profile, `llms.txt` and structured data
- LinkedIn contact

**Why everything ships together.** There's no deadline, and the site's job is to show my thinking and taste as a whole. A half-built world would undercut that. Each audience also needs its own part of the site, so launching without one of them leaves that audience unserved. To still get feedback early, I'll test the front door and the Bank with people privately before building the Doughnut Shop (see Checks).

## Accessibility

- Everything inside the 3D worlds is also available as ordinary text pages.
- Fully usable with a keyboard alone and with a screen reader, meeting WCAG 2.2 AA.
- A reduced-motion option that respects the visitor's device setting.
- Works on an ordinary phone. The 3D world is optional, never required.

## Look and feel

The mood (a sunset gradient and water) is inspired by a book cover, but the site uses my own wave motif and palette. None of the book's layout, typography, text, characters, games or story appear, and the book isn't credited on the site.

## Left out (and why)

- **A scripted or AI-powered guide character.** Visitors explore at their own pace, and the structure of the space should speak for itself.
- **My full CV, phone number, address or other personal details.** These stay private. LinkedIn covers the rest.
- **Hidden text or instructions aimed at AI agents.** Agents see the same honest content as people.
- **Real bank names or branding.** The Bank is invented to keep client work anonymous.
- **A contact form or email address.** LinkedIn only, to avoid spam and keep contact in one place.
- **Visitor tracking (analytics).** Privacy first. Success is judged by the checks below.

## Checks that show it works

1. **5-second test** with 3–5 recruiters: they can say who I am and what I do.
2. **Exploration test** with 3–5 design leads: after exploring, I ask an open question ("Describe this person in three words"). Success is words close to *curious*, *systematic* or *analytical*, without me prompting them.
3. **Agent test:** I ask an AI assistant to find and summarise me from the site. It reports my role and case studies accurately.
4. **Accessibility check:** keyboard-only and screen-reader walkthroughs, plus an automated WCAG check.
5. **Function check:** it loads and works on a phone and on a slow connection, and the LinkedIn link works everywhere.

## Assumptions to test

1. Recruiters will be satisfied by the front door, and design leads will choose to enter the worlds.
2. A 3D world signals technical skill and design taste to design leads rather than distracting them.
3. Personal AI agents will find and use the agent profile and `llms.txt`. These conventions are still emerging.

**Before building:** confirm the case-study content is approved for public use (not confidential).

## Publish and what's next

- **Hosting:** GitHub Pages from this public repository, free of charge (to confirm). A custom domain is optional.
- **Build:** I build it myself with AI assistance, since the build is part of the showcase.
- **Launch:** I'll share it in a LinkedIn post, add it to my LinkedIn Featured section and put the link on my CV.
- **Next:** act on the test feedback, then consider adding more case studies to the Bank or new worlds, and keep the agent profile up to date as the conventions mature.

## Risks

- **3D performance on phones and older laptops.** Mitigated by keeping the worlds optional and providing text versions.
- **Building all three worlds before launch means longer without public feedback.** Mitigated by private tests of the front door and the Bank first.

## Open questions

- The site's name (my name is shown as Lara Moseley)
- The palette and wave motif (decided at design time)
