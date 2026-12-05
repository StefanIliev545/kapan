# Getting Kapan’s first visitors

**Kapan brings lending markets and existing positions into one place.** Compare supply and borrowing rates by asset and network. Connect a wallet to see collateral, debt and the actions each supported position offers. For a first visit, lead with “How do USDC lending markets on Base compare today?”

| Who to reach | What to offer |
| --- | --- |
| **First audience.** People already holding or supplying USDC on Base | A shareable comparison. Open USDC in the filtered explorer and compare supply APY and utilization across two markets. |
| **Next audience.** Borrowers using a supported lending protocol | A walkthrough of Positions. Find an existing debt and inspect the repayment preview. |

## A ten-day founder launch

| When | Action |
| --- | --- |
| Day 1 | Open the tagged link on a phone. Confirm two comparable USDC rows load and the market-opening event arrives in production analytics. Record the network filter, asset and rows. Postpone the comparison if the rows are missing. |
| Day 2 | Post the recording from the founder’s X account. Find one recent Base lending discussion where someone asked about USDC rates. Note the protocols readers mention. |
| Days 3–5 | Send the moderator the note below. If invited, answer the original question in the thread, disclose your role and share the comparison. Offer the guide once published if someone asks how to read the figures. [Community comparison](https://kapan.finance/markets?network=base&q=USDC&utm_source=discord&utm_medium=community&utm_campaign=base-usdc) · [Reading guide](https://kapan.finance/blog/how-to-compare-usdc-lending-markets?utm_source=discord&utm_medium=community&utm_campaign=base-usdc) |
| Days 6–8 | Invite a respondent to a five-minute walkthrough. Let them find two markets unaided. Ask “What would you still need to know?” Offer the borrower demo to someone with an existing loan. |
| Days 9–10 | Spend twenty minutes reviewing visits, market openings and replies. Choose the next move below. |

### Founder post for X

> Holding USDC on Base? I built Kapan so you can compare lending markets before connecting a wallet. Open USDC to see supply APY and utilization side by side. What would you check next before supplying?
>
> https://kapan.finance/markets?network=base&q=USDC&utm_source=x&utm_medium=social&utm_campaign=base-usdc

### Note to a community moderator

> Hi! I build Kapan. I saw the discussion here about comparing USDC lending rates on Base. I can reply with a short screen recording showing how to compare two markets, including where to find utilization. Would that be useful in the thread? Happy to send you the recording first.

Follow the moderator’s preferred format. Leave it there if they decline or don’t reply.

### Borrower demo, spoken over the screen

> “Here’s a position I can show with permission. In Positions I’ll select its network, open the protocol and find the debt token. This row shows what’s outstanding. I’ll open Repay so we can inspect what the wallet would be asked to do, then close the preview. When you check your own loan, which part do you look for first?”

Demonstrate a position that offers Repay. Crop wallet identifiers from recordings and stop before signing. Send this link for an opt-in community demo. [Open Positions](https://kapan.finance/app?utm_source=partner&utm_medium=community&utm_campaign=position-review)

## Decide what to repeat

Keep one line per placement with its date, channel, visits, market openings and an anonymous reader remark. In Vercel Analytics, filter tagged Markets pageviews and `Market explored` events by campaign. For the latter, select `network=base`. Each expansion counts, including repeats. The event omits the symbol. Tags persist in the browser session when storage is available. For borrowers, `token_action_modal_open` with `action=repay` records a preview. Ask whether they found the expected debt. [Attribution rules](../packages/nextjs/utils/campaign.ts) · [Event fields](../packages/nextjs/utils/analytics.ts)

| What happened | Next move |
| --- | --- |
| Little or no traffic | Ask the moderator or a reader where this question actually gets asked. Try one better-matched placement with the same example. |
| Visits arrived, but people struggled to find or interpret the rows | Reproduce the first sticking point on mobile. Fix that instruction or screen and ask the same reader to try again. |
| Independent readers completed the comparison and asked for another asset, network or protocol | Repeat the format for the request you heard twice. Verify that comparison before sharing. |
| Borrowers could locate their debt and asked how to change it | Make the next demo about the specific action they requested on a supported position. |

Keep figures out of evergreen copy. If the recording shows rates, label its date, network and displayed unit. Interactive Markets shows lending APY, while the public Rates directory reports APR from selected sources. Describe only the rows that loaded. Rates can change and a displayed rate cannot establish realized savings.
