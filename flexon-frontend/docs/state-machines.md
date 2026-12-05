# FLEXON frontend: state machines

Six machines that the screens, the mock backend and later the real backend must agree on. Each has a diagram, a transition table, invariants and edge cases. Every rule cites a decision in `docs/decisions.md` (L, C, D), a section or question of `docs/00-audit.md`, the proposal or the walkthrough. Where no source decides, the row says **default** and the point is listed again under [Open points](#open-points) so it can be asked.

How to read the tables:

- **Who** is the role that may trigger the event: organiser, referee, owner, player, or system (the clock, or the payment gateway's webhook). The mock refuses everyone else with `forbidden`, exactly as row-level security will (`CLAUDE.md`, Roles).
- **Guard** is what must be true. When it is not, the call fails with the error code in brackets (`src/contract/errors.ts`) and nothing changes: no alert, no audit entry, no realtime event.
- **Side effects** name three things: alerts (the in-site alert list and browser notifications, SYS-023; transactional messages go through `notify()`, C-22), the audit log entry (`src/contract/audit.ts`), and the realtime event with its channel (`src/contract/realtime.ts`).
- Time is the backend's clock. In the mock it is the rolling matchday clock, which tests can freeze (D-04). Engines never read a clock (`CLAUDE.md` rule 4).
- State names in `code` are the stored values of the contract. Other names are states a person sees that are derived or live only on the device.

Contents: [1 Tournament](#1-tournament) · [2 Match](#2-match) · [3 Entry](#3-entry) · [4 Lineup window](#4-lineup-window) · [5 Payment](#5-payment) · [6 Offline rally queue](#6-offline-rally-queue) · [Open points](#open-points)

---

## 1. Tournament

The organiser's six steps: Published, Entries open, Close entries, Make the draw, Publish the schedule, Results (walkthrough p.16, audit 6.8). Before them a tournament is a draft in the wizard; after them it is completed and its records stay for good (proposal §2).

The step is not stored. `progressStep` (0 to 6) is derived from stored facts: `publishedAt`, the entry state, the status of each category's draw, `schedulePublishedAt` and `resultsPublishedAt` (`src/contract/tournament.ts`). The stored `status` is `upcoming`, `live`, `completed` or `cancelled`.

```mermaid
stateDiagram-v2
  [*] --> Draft: organiser opens the wizard
  Draft --> Published: Publish
  Published --> EntriesOpen: opening date reached
  EntriesOpen --> EntriesClosed: Close entries
  EntriesClosed --> EntriesOpen: Reopen entries
  EntriesClosed --> DrawMade: last category draw confirmed
  DrawMade --> SchedulePublished: Publish schedule
  SchedulePublished --> InPlay: first day or first match started
  InPlay --> Completed: Publish results
  Completed --> [*]

  state "Draft, in the wizard, not listed" as Draft
  state "1 Published, entries not open yet" as Published
  state "2 Entries open" as EntriesOpen
  state "3 Entries closed" as EntriesClosed
  state "4 Draw made" as DrawMade
  state "5 Schedule published" as SchedulePublished
  state "In play, status live" as InPlay
  state "6 Results published, status completed" as Completed
```

### Transitions

| From | Event | Guard | Who | To | Side effects |
|---|---|---|---|---|---|
| none | Open the wizard | Logged in as organiser | organiser | Draft | None. The draft lives in the wizard and is not listed anywhere (ORG-012) |
| Draft | Publish | Name given; end date not before start date; at least one category; entries close after they open; squad minimum not above maximum (audit 2.2) [`validation`] | organiser | Published, or Entries open if the opening date has passed | Stored with `status` `upcoming` and `publishedAt`. Audit `tournament_publish`. Listed on the Sports Hub at once (the prototype's publish never reached the hub, audit 10 item 32). Realtime: `tournament:{id}` `updated` |
| Published | Opening date reached | None | system (clock) | Entries open | Entry state `open` on every view (C-36). Realtime: `tournament:{id}` `updated` and `places`. No audit entry, no alert |
| Entries open | Close entries | None | organiser | Entries closed | Entry state `closed` everywhere (C-36); the entry flow answers `entries_closed`. Audit `entries_close`. Realtime: `tournament:{id}` `updated`. The Draw tab unlocks (audit 6.2) |
| Entries open | Closing date reached | None | system (clock) | Entries open for the organiser, closed for the public | Entry state `closed` for players (C-36: the label follows the dates). Step 3 stays the current step until the organiser chooses Close entries (**default**) |
| Entries closed | Reopen entries (ORG-057) | No draw is confirmed [`invalid_state`]; a closing date in the future | organiser | Entries open | Unconfirmed draws are discarded. Audit `entries_reopen`. Realtime: `tournament:{id}` `updated` |
| Entries closed | Confirm a category's draw | Entries closed; that category has a generated draw | organiser | Entries closed, or Draw made when it was the last category | Audit `draw_confirm`. Realtime: `tournament:{id}` `draw`. After the last one the public page gains Standings and Bracket (C-23) |
| Draw made | Publish schedule | Every draw confirmed; the draft schedule has no unresolved clash (audit 6.4) [`schedule_clash`] | organiser | Schedule published | Matches are created as `scheduled` (machine 2); for a league, ties and their windows (machine 4). Audit `schedule_publish`. Realtime: `tournament:{id}` `schedule`. Alerts to entered players and to followers that the schedule is out (proposal §11, walkthrough p.19) |
| Schedule published | First day reached, or first match started | None | system (clock), or organiser by starting a match | In play | `status` `live`; the day counter ("Day 3 of 4") is derived. Realtime: `tournament:{id}` `updated`. (**default**: no source says what flips the status) |
| In play | Publish results | Every match is `completed` [`invalid_state`, with the count of unfinished matches] | organiser | Completed | `status` `completed`, `resultsPublishedAt`, champions recorded from the finals or the league table. Audit `results_publish`. Realtime: `tournament:{id}` `updated`. Alert to followers with the champions (ORG-025) |
| Any step after Published | Edit the set-up (ORG-024) | The field is still free: groups and qualifiers until that category's draw is confirmed; a category's scoring until it has a result; courts and dates until the schedule is published | organiser | Same step | Audit `tournament_edit` with before and after. Realtime: `tournament:{id}` `updated` |

### What each step unlocks

| Step | Button (organiser) | What the public sees from then on |
|---|---|---|
| Draft | Publish (end of the wizard) | Nothing |
| 1 Published | None: step 2 happens on the opening date, which the row shows | The tournament in the listing; its page with Overview, Schedule (a message that the schedule comes after entries close) and Rules (C-23); no Enter control |
| 2 Entries open | Close entries | "Entries open", the Enter control with fee and places left, the entry flow (C-36, C-13) |
| 3 Close entries | Make the draw (opens the Draw tab) | "Entries closed", no Enter control; the entry flow refuses |
| 4 Make the draw | Publish the schedule (opens the Schedule tab) | The Standings and Bracket tabs (C-23); groups with every entry on zero. For a league: Standings is the league table and Bracket the playoffs (audit question 23) |
| 5 Publish the schedule | Publish results (only once every match is completed) | Matches by day with court and time; from the first day, live scores, standings and brackets that fill in |
| 6 Results | None: "All steps done" | Completed, with champions; listed under Past and under Champions on the Play home |

### Invariants

1. Steps are done in order and never skipped; the API refuses a later step with `invalid_state`.
2. Only the next step has a button (walkthrough p.16, ORG-023). Step 2 has none because the clock does it.
3. "Entries open" or "Entries closed" is one derived value shown the same on every view (C-36).
4. Places are counted from entries, never stored (C-13).
5. One draw per category (audit 6.2); step 4 is done only when every category that has entries has a confirmed draw.
6. Only organisers trigger a step, and Flexon is the only organiser (L-07).
7. A completed tournament is never deleted: past winners and results stay (proposal §2).

### Edge cases

- **Publish with the opening date already passed:** the tournament goes straight to Entries open.
- **A category with fewer than two entries at close:** its draw cannot be generated (SYS-017). The organiser reopens entries or switches the category off; until then step 4 cannot finish.
- **Desk entries after close:** allowed for a category until its draw is confirmed (**default**, ORG-029).
- **Withdrawal after a draw is confirmed:** the draw is not redone. The entry's matches are awarded as walkovers by the organiser (machine 2).
- **A result corrected after results are published:** allowed (L-12). If the final's winner changes, the champion is recomputed and the change is in the audit log.
- **League:** "Make the draw" is generating the round-robin ties (ORG-044); playoff ties are made from the top four while the league is in play (C-19, ORG-054).
- **`cancelled`:** the contract has the status, and no source defines who is told or refunded. Not built until decided (open point 10).

---

## 2. Match

Stored `status`: `scheduled`, `called`, `live`, `completed`, shown as "Scheduled", "Called to court", "Live, scoring open", "Completed, locked" (walkthrough p.13, `src/contract/match.ts`; `called` with `calledAt` is D-22, for the contract keeper to add). The score is not stored: it is the replay of the match log (SYS-015): rallies, time-outs of every kind, the setup (toss, ends, starting servers), starting-server changes, end changes, penalties, retirements and forfeits (D-23, `src/lib/README.md`). How the match was decided is the result's `outcome`: `played`, `retired`, `game_forfeit`, `match_forfeit`, `walkover`, `withdrawn`, with a reason.

```mermaid
stateDiagram-v2
  [*] --> scheduled: schedule published or knockout built
  scheduled --> scheduled: organiser moves time or court
  scheduled --> called: organiser calls the match to its court
  called --> called: 10 minutes, game forfeit available; 15, match forfeit available
  called --> live: organiser starts the match
  called --> completed: match forfeit for late arrival
  scheduled --> live: organiser starts the match
  live --> live: rally, undo, time-out, setup, end change, penalty, game forfeit, partner retires
  live --> completed: referee confirms the result (played, retired, forfeit)
  live --> completed: organiser awards a forfeit
  completed --> completed: organiser corrects the result
  completed --> [*]

  state "scheduled" as scheduled
  state "called, the reporting clock runs (18.F)" as called
  state "live, scoring open for the court's referee" as live
  state "completed and locked" as completed
```

### Transitions

| From | Event | Guard | Who | To | Side effects |
|---|---|---|---|---|---|
| none | Schedule published, or a knockout round built | Draw confirmed (machine 1) | organiser | `scheduled` | Match created with court, time and sides; an undecided side holds its source, "winner of quarter-final 1" (SYS-018). Realtime: `tournament:{id}` `schedule` |
| `scheduled` | Start match and score, with the first server (audit question 13) | The court has no live match; both sides are known; for a league tie match the tie has started and both lineups are locked (machine 4) [`invalid_state`] | organiser | `live` | `startedAt` set. Scoring opens for that court's referee (proposal §9: only live matches can be scored). Audit `match_start`. Realtime: `match:{id}` `status`, `court:{n}` `assignment`, `tournament:{id}` `match`, `organiser:today` `board`. Alert to players and followers that it has begun (PLAY-021) |
| `scheduled` | Move (new time, new court) | The court is free then and no player of either side is on another court then [`schedule_clash`, naming the other match] | organiser | `scheduled` | `movedFrom` set. Audit `move` with the old and new slot. Realtime: `match:{id}` `moved`, `court:{n}` `assignment` for both courts, `tournament:{id}` `schedule`. Alerts to the players and to followers of the match, its category or its tournament (C-14, proposal §5). The walkover clock restarts from the new time. For a league tie match the tie moves and the window is recalculated (C-26, machine 4), and both owners are alerted |
| `scheduled` | Call to court | The court has no live match | organiser | `called` | `calledAt` set: the reporting clock of 18.F starts (D-22). Realtime: `court:{n}` `assignment`, `organiser:today` `board`. Alert to the players |
| `called` | 10 minutes pass after the call | A side has not reported | system (clock) | `called`, forfeit available | `forfeitState(now, calledAt, rules)`: a multi-game match offers "Game forfeit available" (18.F.1); a one-game match offers "Match forfeit available" (18.F.1, 22.G.2). Nothing is imposed by the clock. Realtime: `organiser:today` `board` |
| `called` | 15 minutes pass after the call | Multi-game match; a side has not reported | system (clock) | `called`, match forfeit available | "Match forfeit available" (18.F.2) |
| `called` | Extend reporting time (minutes, reason) | Organiser only | organiser | `called` | Both steps move by the minutes granted (16.M). Audit `extend` |
| `called` | Game forfeit for late arrival | Game forfeit available; multi-game match | organiser | `live` | A `game_forfeit` event (`cause: late_arrival`) opens the log: game 1 written at the target to nil (22.H); the deciding game then has no end change (21.B). Audit `forfeit` |
| `called` | Match forfeit for late arrival (winner, reason) | Match forfeit available [`invalid_state`, `validation`] | organiser | `completed` | Every game at the target to nil (22.K), `outcome: match_forfeit` (FLEXON's "walkover", C-27). Audit `walkover`. Realtime: `match:{id}` `result` and `status`, `tournament:{id}` `standings`. Standings recompute; the winner advances. Alert to players and followers. Both sides absent: the organiser decides the winner by coin toss (Case 4-23) |
| `live` | Rally, undo (also "Undo to …", Case 3-26), time-out of any kind, setup, starting-server change, end change, penalty | Sent by the device that holds the scorer for this match; the next sequence number (machine 6) [`scorer_locked`, `sequence_gap`]; the engine refuses what the rules do not allow now (a standard time-out with none left, a second medical time-out for one player, a setup after the first rally, an end change that is not due) | referee of that court; an organiser who took over | `live` | One row of the match log. Realtime: `match:{id}` `score` (and `timeout`), `court:{n}`, `tournament:{id}` `match`. Audit `undo`, `timeout`, `penalty`. A technical foul changes the score (22.E.1); a game forfeit (by escalation or logged) writes the game at the target to nil and play goes on (22.F to 22.H). Alert to followers at the end of each game (PLAY-021) |
| `live` | A doubles player retires and the partner plays on | Doubles; the partner is on court | referee | `live` | `retirement` with `partnerContinues`; the player is off court for the rest of the match (21.C.9, CD 17) |
| `live` | Retirement, match forfeit (logged or reached by escalation: a second technical foul, or a warning after a conduct game forfeit, 22.I.7) | As for a rally | referee; an organiser who took over | `live`, match over | The replay ends the match: scores per 23.A.4 (retirement) or 22.K (forfeit), `outcome` and reason set. Confirm result follows as for a played match |
| `live` | Confirm result | The match is over under its rules (games to the target, win by 2, best of N: L-10); the referee's queue is empty (machine 6) [`invalid_state`] | referee of that court; an organiser who took over | `completed` | Result stored and locked with `confirmedBy`. Audit `confirm`. Realtime: `match:{id}` `result` and `status`, `court:{n}` `assignment` with the next match, `tournament:{id}` `standings` and `match`. Standings recompute (SYS-016); the winner is placed in the next round (SYS-018); ratings recompute (SYS-029). Alert to players and followers with the game scores. The referee stays on the court and sees the next match (C-33). The last match of a league tie completes the tie and updates the league table (C-30) |
| `live` | Award a forfeit (a side cannot go on, paddle not approved 18.A.2, director's forfeit 22.J) | Reason given | organiser | `completed` | A `match_forfeit` event ends the log: every game at the target to nil (22.K); the rallies already played stay in the log (**default**) |
| `live` | Move to another court | The new court has no live match [`schedule_clash`] | organiser | `live` | As Move; scoring passes to the new court's referee (**default**: the prototype offers Move on a live match, audit 2.2) |
| `completed` | Correct the result (new game scores, reason) | Organiser only [`forbidden`]; reason given; the scores are a valid result under the category's rules [`validation`] | organiser | `completed` | The match stays completed; rally scoring is not reopened (audit question 5). A correction row keeps the old and new scores, who and when (L-12). Audit `correct`. Realtime: `match:{id}` `result` with `isCorrection` true, `tournament:{id}` `standings`. Standings, bracket and ratings recompute. Alert to players and followers that the result changed |

### Invariants

1. Only a `live` match can be scored, and a court has at most one live match.
2. A referee scores only the live match on their own court (L-11, C-09); an organiser can open any court's scorer.
3. `completed` is final for referees. Only organisers change a completed result, and every change is logged (L-12).
4. The score on every view is the replay of the same rally log, so the scorer, the match centre and the organiser's card can never disagree for longer than the delivery delay.
5. A walkover or forfeit is never imposed by the clock (C-27, D-22): the clock only makes it available, counted from `calledAt`.
6. Every alert comes from an event: there is no alert without a move, a start, a game, a result or a correction behind it (C-14).
7. Sequence numbers of score events rise by one; the server applies each event once, in order (machine 6).
8. Every result names its `outcome`; a team withdrawn, retired or forfeited from a round-robin event leaves the table (15.B.4.a, D-21).

### Edge cases

- **Start when a side is still "winner of ...":** refused; the earlier match must be confirmed first.
- **Move to the slot the match already has:** nothing changes and nobody is alerted.
- **Two moves of one match at almost the same time:** the second is checked against the slot left by the first and may fail with `schedule_clash`; each accepted move alerts once.
- **A correction that changes the winner of a knockout match:** if the next match has not started, the other side replaces the old winner there. If it is live or completed, nothing is changed automatically; the later match is flagged for the organiser (SYS-018, ORG-009). **default**
- **A walkover in a knockout match:** the awarded side advances like any winner.
- **Undo after the match-winning rally:** allowed until the result is confirmed (REF-005); after that only a correction.
- **A league tie match:** the two sides' players come from the lineups locked at the tie's start (machine 4), not from an entry.
- **The referee is offline when the organiser starts the match:** the match is live for viewers at 0–0; the scorer opens when the device is back.
- **The organiser takes over scoring from a referee:** the scorer lock moves to the organiser's device and the referee's device is told. The audit log has no action for this yet (open point 8).

---

## 3. Entry

One entry is one player, one pair or one league team in one category. The first steps are the entry flow on the device (walkthrough p.9, proposal §4); nothing is stored until the player accepts the rules on the Pay step. From then on the stored `status` is one of `pending_payment`, `seeking_partner`, `pending_partner`, `pending_review`, `confirmed`, `waitlist`, `withdrawn`, `rejected` (`src/contract/entry.ts`).

```mermaid
stateDiagram-v2
  [*] --> Started: category chosen
  Started --> Details: continue
  Details --> MobileVerified: code verified, or already logged in
  MobileVerified --> PartnerStep: doubles or league
  MobileVerified --> Submit: singles
  PartnerStep --> Submit: partner named, or find me a partner, or team name
  Submit --> PaymentPending: place free
  Submit --> Waitlisted: category full and waitlist allowed
  PaymentPending --> Paid: payment captured
  Paid --> PartnerPending: partner invited and not confirmed yet
  Paid --> SeekingPartner: asked for a partner
  Paid --> PendingApproval: organiser approves each
  Paid --> Confirmed: automatic approval
  PartnerPending --> PendingApproval: partner confirms, manual approval
  PartnerPending --> Confirmed: partner confirms, automatic approval
  PartnerPending --> Waitlisted: 48 hour hold ends, keeps its position (D-18)
  Waitlisted --> Waitlisted: partner confirms after the hold (D-18)
  SeekingPartner --> PendingApproval: organiser pairs, manual approval
  SeekingPartner --> Confirmed: organiser pairs, automatic approval
  PendingApproval --> Confirmed: organiser approves
  PendingApproval --> Rejected: organiser rejects
  Waitlisted --> PaymentPending: promoted, not paid yet
  Waitlisted --> PendingApproval: promoted, already paid
  Confirmed --> Waitlisted: organiser moves it
  Confirmed --> Withdrawn: player or organiser withdraws
  PendingApproval --> Withdrawn: player withdraws
  PartnerPending --> Withdrawn: player withdraws
  Rejected --> Refund
  Withdrawn --> Refund
  Refund --> [*]
  DeskEntry --> Confirmed: paid at the desk
  DeskEntry --> PaymentPending: not paid yet
  [*] --> DeskEntry: organiser adds an entry

  state "Started, step 1" as Started
  state "Details, step 2" as Details
  state "Mobile verified, step 3" as MobileVerified
  state "Partner or team, step 4" as PartnerStep
  state "Accept the rules, step 5" as Submit
  state "pending_payment" as PaymentPending
  state "Paid" as Paid
  state "pending_partner, place held 48 hours" as PartnerPending
  state "seeking_partner" as SeekingPartner
  state "pending_review" as PendingApproval
  state "confirmed" as Confirmed
  state "waitlist" as Waitlisted
  state "withdrawn" as Withdrawn
  state "rejected" as Rejected
  state "Refund, machine 5" as Refund
  state "Desk entry" as DeskEntry
```

"Paid" is the instant the payment is captured; the entry leaves it at once for one of four states. The player sees: Waiting for partner (`pending_partner`), Finding a partner (`seeking_partner`), To review (`pending_review`), Confirmed, Waitlist with a position, Withdrawn, Rejected (PLAY-038).

### Transitions

| From | Event | Guard | Who | To | Side effects |
|---|---|---|---|---|---|
| none | Choose a category (step 1) | Entries open [`entries_closed`]; not already entered in it [`duplicate_entry`]; the category admits the player [`not_eligible`] | player | Started | None; nothing is stored |
| Started | Fill "Your details" (step 2) | The fields the organiser set to Required are filled (C-34) | player | Details | None |
| Details | Verify the mobile (step 3) | A correct, unexpired code [`code_invalid`, `code_expired`, `too_many_attempts`]; skipped for a logged-in player (audit question 20) | player | Mobile verified | The player's profile and session are created (L-11) |
| Mobile verified | Step 4 | Doubles: a partner's name and mobile, or "Find me a partner instead" when the organiser allows it. League: a team name. Singles: no step 4 | player | Accept the rules | None |
| Accept the rules | Submit (step 5) | The rules and the refund policy are accepted; entries still open; a place is free | player | `pending_payment`; or straight on when the fee is switched off | Entry stored with its number (#FX-...). An order is created (machine 5). Realtime: none yet |
| Accept the rules | Submit when the category is full | The tournament's setting is "Start a waitlist"; with "Close it" the call fails [`category_full`] | player | `waitlist` | Entry stored with a waitlist position; no order is created (**default**, open point 1). Alert to the player with the position. Realtime: `organiser:entries` `review` |
| `pending_payment` | Payment captured (machine 5) | The webhook reports it | system (webhook) | Paid, then one of the four rows below | The place is taken from this moment. Receipt and GST invoice by `notify()` (C-22). Realtime: `tournament:{id}` `places`, `organiser:entries` `payment` |
| Paid | Partner invited | The partner has not confirmed | system | `pending_partner` | Partner link sent by `notify()`; the place is held until `holdUntil`, 48 hours from now (walkthrough p.9), also for an entry promoted from the waitlist |
| Paid | Asked for a partner | "Let players ask for a partner" is on | system | `seeking_partner` | Listed for the organiser to pair before the draw (ORG-031) |
| Paid | Nothing is missing | "Who confirms an entry" is "I approve each" | system | `pending_review` | Realtime: `organiser:entries` `review` with the new count |
| Paid | Nothing is missing | "Who confirms an entry" is "Automatic on payment" | system | `confirmed` | Entry confirmation by `notify()`. Alert to the entrant |
| `pending_partner` | Partner confirms from the link | The token is valid; the partner verifies the invited mobile [`forbidden`]; the hold has not ended; the partner has no other entry in the category [`duplicate_entry`] | player (the partner) | `pending_review` or `confirmed`, by the approval setting | Alert to the payer. Realtime: `organiser:entries` `review` |
| `pending_partner` | 48 hours pass | Not confirmed | system (clock) | `waitlist`, incomplete | The place is freed and goes to the first complete waitlisted entry (D-18). The entry keeps its position by payment time. Alert to the payer (audit question 18) and a `partner_hold_ended` item in the organiser's "needs you" until the partner confirms. Realtime: `tournament:{id}` `places`, `organiser:today` `board` |
| `waitlist`, incomplete | Partner confirms from the link (D-18) | The token is valid; the partner verifies the invited mobile [`forbidden`]; no other entry in the category [`duplicate_entry`] | player (the partner) | `waitlist`, complete | The entry is offered the next free place before every entry behind it; if a place is free now, it is the candidate at once. Alert to the payer; the "needs you" item goes. Realtime: `tournament:{id}` `places`, `organiser:today` `board` |
| `seeking_partner` | Organiser pairs two players (ORG-031) | Both are seeking in the same category; the pair is admitted by the category; no draw confirmed for it | organiser | `pending_review` or `confirmed` | The two entries become one pair entry. Audit `entry_edit`. Alert to both players |
| `pending_review` | Approve | A place is still held for it | organiser | `confirmed` | Audit `entry_approve`. Confirmation by `notify()` and an alert to the entrant. Realtime: `organiser:entries` `review`. A league team entry also creates the team with the entrant as owner (C-37) |
| `pending_review` | Reject (reason) | None | organiser | `rejected` | Audit `entry_reject`. A refund of the full amount is created (machine 5; the prototype promised it and made none, audit 6.7). Alert to the entrant. Realtime: `tournament:{id}` `places`, `organiser:entries` `review` and `refund` |
| `waitlist` | Promote | A place is free [`category_full`]; the entry is complete, and is the first complete entry in the list (audit question 19, D-18) [`invalid_state`] | organiser | `pending_payment` if not paid, else `pending_review` or `confirmed` | Audit `waitlist_promote`. Alert to the player. Realtime: `tournament:{id}` `places` |
| `confirmed` | Move to the waitlist (Edit entry) | None | organiser | `waitlist` | Audit `entry_edit`. Alert to the players |
| `confirmed`, `pending_review`, `pending_partner`, `seeking_partner` | Withdraw | The player owns the entry, or the actor is an organiser | player; organiser | `withdrawn` | Audit `entry_withdraw`. A refund request is created with the amount the tournament's policy gives (machine 5). The place is freed. Alert to the other player of the pair. Realtime: `tournament:{id}` `places`, `organiser:entries` `refund` |
| none | Add an entry at the desk (ORG-029) | Organiser; the category is not full, or its setting is "Start a waitlist"; no duplicate | organiser | `confirmed` when "Paid at the desk" is ticked, else `pending_payment` | A payment with the method `desk` and no gateway fee. WhatsApp confirmation by `notify()` (walkthrough p.17). Realtime: `tournament:{id}` `places` |

### Invariants

1. A player holds at most one entry in a category (C-16).
2. Places taken are counted from entries, and the same number is shown on every view (C-13).
3. An entry is confirmed only after payment, unless the fee is switched off or it was paid at the desk.
4. In manual mode nothing is confirmed without an organiser's approval; a rejection always creates a refund.
5. A partner link is the only secret in the flow; it is sent by `notify()` and never listed by any read method (`src/contract/entry.ts`).
6. A full category either starts a waitlist or closes, by the tournament's setting; it never takes more entries than its limit (audit 6.6).
7. Every decision by an organiser on an entry is in the audit log.

### Edge cases

- **Entries close while a player is in the flow:** Submit fails with `entries_closed`. A payment captured after the close, for an entry stored before it, still counts.
- **The last place is paid for twice at once:** capacity is checked again at capture. The later payment's entry goes to the waitlist, the player is told, and a refund can be requested (**default**, open point 2).
- **A `pending_payment` entry that is never paid:** it holds no place and is dropped when entries close (**default**).
- **The partner already has an entry in the category:** confirming fails with `duplicate_entry`; the payer is alerted and the organiser can change the partner (ORG-030).
- **The partner never answers:** after 48 hours the entry goes to the waitlist (audit question 18), keeps its position, and is skipped while incomplete: the freed place goes to the first complete entry (D-18). The partner may still confirm from the link, or the organiser names another partner (ORG-030); either way the entry is offered the next free place first. If no complete entry waits, the place stays free. There is no "decline" action in any source (open point 9).
- **Withdrawal after entries close:** the policy "Full refund until entries close" then gives nothing by itself; the organiser may still refund (machine 5).
- **Withdrawal after the draw is confirmed:** the draw stands and the entry's matches become walkovers awarded by the organiser (machine 2).
- **League team entry:** the entrant becomes the team owner once approved (C-37), then logs in at `/owner` with the same mobile. The squad is added there, within 6 to 10 players (C-20).
- **Organiser changes the form after publishing:** entries already stored keep their answers; new entries see the new form (ORG-027).

---

## 4. Lineup window

One window for each team in each league tie. It opens 30 minutes before the tie, closes at the start, and moves with the tie (L-10, proposal §8). A submitted lineup is valid at once, stays editable until the start, and is hidden from the other team until then (L-13, C-25). The window phase is derived from the tie's start (`not_open`, `open`, `closed`: `src/contract/rules.ts`); the stored lineup `status` is `submitted`, `rejected` or `locked` (`src/contract/team.ts`).

```mermaid
stateDiagram-v2
  [*] --> NotOpen: tie scheduled
  NotOpen --> Open: 30 minutes before the tie
  Open --> Submitted: owner submits
  Submitted --> Submitted: owner changes and submits again
  Submitted --> Rejected: organiser rejects
  Rejected --> Submitted: owner resubmits
  Submitted --> Locked: tie start reached
  Rejected --> Locked: tie start reached
  Open --> Missing: tie start reached with no lineup
  Missing --> NotOpen: organiser reschedules the tie
  Missing --> Closed: organiser awards walkovers
  Submitted --> Kept: tie moved later, window not open again yet
  Kept --> Submitted: new window opens
  Open --> NotOpen: tie moved later
  Locked --> [*]
  Closed --> [*]

  state "Not open" as NotOpen
  state "Open, no lineup yet" as Open
  state "submitted, editable, hidden from the other team" as Submitted
  state "rejected, owner asked to resubmit" as Rejected
  state "Lineup kept, window not open" as Kept
  state "locked at the start, shown to both teams" as Locked
  state "Lineup missing at the start" as Missing
  state "Closed by walkovers" as Closed
```

### Transitions

| From | Event | Guard | Who | To | Side effects |
|---|---|---|---|---|---|
| none | Tie scheduled | League ties generated (ORG-044) | organiser | Not open | Window computed as start minus 30 minutes to start (SYS-020). Realtime: `team:{teamId}` `tie` |
| Not open | Start minus 30 minutes reached | None | system (clock) | Open | Alert to both owners that the window is open (SYS-023). Realtime: `team:{teamId}` `tie` with the window |
| Open | Submit lineup | The team's owner, with access on [`forbidden`, `access_paused`]; before the start [`window_closed`]; the lineup is valid: the right number of players for each tie match, each match's players of the right group, mixed with one of each, a player in at most one doubles or singles match plus the mixed doubles (audit 8.3, audit question 4) [`lineup_invalid`] | owner | `submitted` | Valid at once (C-25). Audit `lineup_submit`. Realtime: `team:{teamId}` `lineup` on that team's channel only; `organiser:entries` `review` (it is listed for oversight). Nothing reaches the other team |
| `submitted` | Change and submit again | As Submit | owner | `submitted` | As Submit, with a new submitted time (walkthrough p.24) |
| `submitted` | Reject (reason) | The window is open [`window_closed`] | organiser | `rejected` | Audit `lineup_reject`. Alert to the owner to resubmit. Realtime: `team:{teamId}` `lineup` |
| `rejected` | Resubmit | As Submit | owner | `submitted` | As Submit |
| `submitted`, `rejected` | Tie start reached | None | system (clock) | `locked` | The last submitted lineup stands, also one that was rejected and not replaced (C-25). The tie's matches take their players from it (machine 2). When both teams are locked, each lineup is shown to the other team (L-13). Realtime: `team:{teamId}` `lineup` on both channels |
| Open | Tie start reached | No lineup submitted | system (clock) | Missing | The organiser sees "Lineup missing" with the team's name; the tie's matches cannot be started. No forfeit (audit question 3). Alert to that owner. Realtime: `organiser:today` `board` |
| Not open, Open | Tie moved (machine 2) | A valid move | organiser | Not open, or Open, by the new start | Window recalculated. Alert to both owners with the new time and window (walkthrough p.24: "Your lineup window moved with it"). Audit `move`. Realtime: `team:{teamId}` `tie` |
| `submitted`, `rejected` | Tie moved earlier, or later with the new window already open | A valid move | organiser | Same state | The lineup is kept; the countdown follows the new start |
| `submitted`, `rejected` | Tie moved later, new window not open yet | A valid move | organiser | Lineup kept | The lineup is kept and cannot be changed until the new window opens |
| Lineup kept | New start minus 30 minutes reached | None | system (clock) | `submitted` | Editable again until the new start. Alert to the owner |
| Missing | Organiser reschedules the tie | The new start is in the future | organiser | Not open, or Open | A new window opens for both teams (proposal §8: a missed window is fixed by rescheduling). The other team's lineup is kept and stays hidden |
| Missing | Organiser awards walkovers on the tie's matches | 10 minutes after the start (L-10) | organiser | Closed | Machine 2 for each match; the tie completes and the league table updates |

### Invariants

1. The window is exactly the 30 minutes before the tie's start, and it moves whenever the start moves (L-10).
2. At the start the last submitted lineup stands; nothing needs approval for the tie to go ahead (C-25).
3. Before the start no response and no realtime event gives a team the other team's lineup: `opponentLineup` is null and the `team:{teamId}` channel carries only that team's own lineup (L-13, `src/contract/realtime.ts`). Organisers can see both at any time.
4. An owner acts for their own team only and cannot change a tie's time or court (proposal §7, §12).
5. Nothing is forfeited by the clock; only the organiser reschedules or awards walkovers (audit question 3).
6. The countdown shown is derived from the start and the backend's time, as minutes and seconds left, with the ring showing the share of the 30 minutes that remains (audit 6.5).

### Edge cases

- **One lineup is missing at the start:** the lineup that was submitted is locked but stays hidden, so the team that missed its window cannot see it before picking its own after a reschedule (**default**, open point 4).
- **Both lineups are missing:** the tie is flagged once for both teams.
- **The tie is moved while the owner has the pick screen open:** the screen shows the new window at once; a submit after the new start fails with `window_closed`.
- **The tie is moved earlier to a start less than 30 minutes away:** the window is open at once with the time that is left.
- **A tie that has started is moved** (rain, a court change): locked lineups stay locked and shown; the window does not reopen (**default**).
- **A player in a submitted lineup is removed from the squad:** that match is cleared from the lineup and marked incomplete, and the owner is alerted (audit question 32). If it is still incomplete at the start, the organiser sees it as a missing lineup.
- **A player added during the window:** eligible only after confirming the WhatsApp invite (audit question 32).
- **Owner access paused during the window:** the owner's calls fail with `access_paused`; a lineup already submitted still stands at the start.
- **A tie that includes singles:** one player for that match; the same player may also play the mixed doubles (audit question 4).

---

## 5. Payment

Razorpay's flow, mocked (L-14): UPI, card and net banking; a receipt and a GST invoice; refunds. Used for a player's entry fee and for a team fee (L-13). Three stored records: the order (`created`, `paid`, `failed`, `cancelled`), the payment (`paid`, `refund_pending`, `refunded`) and the refund (`requested`, `processed`, `declined`) (`src/contract/payment.ts`). "Checkout open" and "authorised" happen in the checkout and at the gateway; on the backend the order stays `created` through both.

```mermaid
stateDiagram-v2
  [*] --> OrderCreated: Pay chosen
  OrderCreated --> CheckoutOpen: checkout opens
  CheckoutOpen --> Authorised: UPI, card or net banking approved
  CheckoutOpen --> Failed: gateway refuses
  CheckoutOpen --> Cancelled: person closes the checkout
  CheckoutOpen --> TimedOut: no answer in time
  Authorised --> Captured: webhook reports the capture
  Authorised --> TimedOut: webhook late
  TimedOut --> Captured: webhook arrives later
  Failed --> OrderCreated: retry with a new order
  Cancelled --> OrderCreated: retry with a new order
  TimedOut --> OrderCreated: retry with a new order
  Captured --> Receipted: receipt and GST invoice issued
  Receipted --> RefundRequested: withdrawal, rejection or organiser request
  RefundRequested --> Refunded: organiser refunds, full amount
  RefundRequested --> PartRefunded: organiser refunds part
  RefundRequested --> Receipted: organiser declines
  PartRefunded --> RefundRequested: a further request
  Refunded --> [*]

  state "Order created" as OrderCreated
  state "Checkout open" as CheckoutOpen
  state "Authorised at the gateway" as Authorised
  state "Captured, order and payment paid" as Captured
  state "Paid, receipt and GST invoice sent" as Receipted
  state "Order failed" as Failed
  state "Order cancelled" as Cancelled
  state "Timed out, waiting for the webhook" as TimedOut
  state "Refund requested, payment refund_pending" as RefundRequested
  state "Part refunded, payment paid" as PartRefunded
  state "Refunded in full" as Refunded
```

### Transitions

| From | Event | Guard | Who | To | Side effects |
|---|---|---|---|---|---|
| none | Pay | The entry is `pending_payment` (or the team fee is due); it has no paid payment [`conflict`]; the rules are accepted | player; owner for a team fee | Order created | Order stored with the amount in paise. The same request sent again with the same key returns the same order |
| Order created | Checkout opens | None | player; owner | Checkout open | The sheet names "Flexon Ventures", the amount and the three methods (SYS-028). Nothing stored |
| Checkout open | A method is chosen and approved | None | system (gateway) | Authorised | Nothing stored; the entry is not paid yet |
| Authorised | Webhook: payment captured | The event has not been handled before (the same event again changes nothing); the amount equals the order's | system (webhook) | Captured | Order `paid`; payment `paid` with the method, the gateway fee (2% plus GST, proposal §18) and the receipt and invoice numbers. The entry moves on (machine 3). Realtime: `organiser:entries` `payment`; `team:{teamId}` `fee` for a team fee |
| Captured | Receipt and invoice issued | None | system | Paid | Receipt and GST invoice sent by `notify()` to email and WhatsApp (proposal §4, C-22), and readable under Me or the owner's Payments |
| Checkout open | Gateway refuses | None | system (gateway) | Order failed | The checkout shows the failure and "Try again" [`payment_failed`]. The form behind keeps its data. Nothing is charged |
| Checkout open | Person closes the checkout | None | player; owner | Order cancelled | [`payment_cancelled`]. The Pay step is shown again with its data |
| Checkout open, Authorised | No answer within the checkout's wait limit | None | system (clock) | Timed out | The checkout says the payment is being confirmed and offers a retry. The order stays `created` |
| Timed out | Webhook: payment captured | As above | system (webhook) | Captured | As above; the person sees it on the next read, also after closing the browser |
| Order failed, Order cancelled, Timed out | Try again | The entry is still unpaid | player; owner | Order created (a new order) | None |
| Paid | Refund requested | From a withdrawal (the policy gives the amount), a rejection (the full amount), or the organiser; the amount is not above what is left of the payment [`refund_not_allowed`] | player (by withdrawing); organiser | Refund requested | Refund `requested`; payment `refund_pending`. Audit `refund_request`. Realtime: `organiser:entries` `refund` |
| Refund requested | Refund (one action, proposal §5) | Organiser; an amount up to what is left | organiser | Refunded, or Part refunded | The gateway is asked once (the same refund sent again changes nothing); its webhook sets the refund to `processed` and raises the payment's refunded amount; a full refund sets the payment to `refunded`. Audit `refund`. Alert to the payer. Realtime: `organiser:entries` `refund` |
| Refund requested | Decline | Organiser | organiser | Paid | Refund `declined`; payment back to `paid`. Audit `refund`, with the reason. Alert to the payer |

### Refund amount by policy

| Tournament setting (audit 2.2, form builder) | Withdrawal before entries close | Withdrawal after entries close | Rejection by the organiser |
|---|---|---|---|
| Full refund until entries close | Full amount requested | Nothing requested; the organiser may still refund | Full amount |
| Organiser decides each case | A request with no amount; the organiser sets it, in full or in part | The same | Full amount |
| No refunds | Nothing requested, and the player is told before confirming | The same | Full amount |

### Invariants

1. The webhook is the source of truth. A success shown by the checkout only makes the client read the order again; it never marks anything paid (L-06: webhooks run in Edge Functions).
2. Every write is idempotent: creating an order, handling a webhook event and sending a refund can each be repeated with no second effect.
3. An entry has at most one paid payment.
4. The refunded amount never exceeds the amount paid.
5. Money is whole paise everywhere; totals on Entries are sums over payment records for the chosen scope (C-28), never fixed numbers.
6. No key or secret is in the client or in the mock; real keys come later (L-14, `CLAUDE.md` rule 13).
7. Every refund request and refund is in the audit log (proposal §14).

### Edge cases

- **Two tabs pay for one entry:** the second Pay gets `conflict` once the first is paid. If both captures arrive, the second payment is set to `refund_pending` at once (**default**).
- **The browser is closed after paying:** the webhook still confirms; the entry and the receipt are under `/play/me`.
- **The capture arrives after the category filled:** the payment stands, the entry goes to the waitlist and the player is told (machine 3).
- **The refund fails at the gateway:** the refund stays `requested` with the error and can be retried; the totals do not change.
- **Refund of a desk payment:** there is no gateway payment to refund; the organiser records the refund as made by hand, and it is logged.
- **The fee is switched off for the tournament:** this machine is not entered (audit 10 item 28).
- **Team fee:** the same machine with the team's league entry (L-13). An unpaid fee shows a notice to the owner and a flag to the organiser and blocks nothing (audit question 17).
- **Approve after a refund was processed:** refused; a refunded entry is not confirmed.

---

## 6. Offline rally queue

On the referee's device (L-12, proposal §9, walkthrough p.23). Every tap is saved to the device first and sent second, so a rally is never lost when the signal drops and never counted twice when it returns. The queue lives behind the storage interface (L-05: IndexedDB on web, AsyncStorage on native).

An event is a rally, an undo, a time-out of any kind, or one of the official-rules events of D-23: setup, starting-server change, end change, penalty, retirement, game forfeit, match forfeit (`MatchEvent`, `src/contract/rules.ts`). Every kind is queued, numbered, sent and undone exactly like a rally. It carries the device's `clientId` and a sequence number: 1, 2, 3 ... for that match (`ScoreEvent`, `src/contract/match.ts`; the new kinds are to be added there by the contract keeper). The server keeps `lastSeq`, the number of the last event it accepted.

```mermaid
stateDiagram-v2
  [*] --> Online
  Online --> Online: tap saved, sent and accepted
  Online --> Offline: connection lost or a send fails
  Offline --> Offline: tap saved and counted, or undo
  Offline --> Syncing: connection back
  Syncing --> Synced: every saved event accepted
  Syncing --> Offline: connection lost again
  Syncing --> Conflict: organiser changed the match meanwhile
  Synced --> Online: message shown
  Conflict --> [*]: referee reads the organiser's result

  state "Online, nothing waiting" as Online
  state "Offline, N rallies saved on this device" as Offline
  state "Syncing, sending in order" as Syncing
  state "Synced, viewers see the latest score" as Synced
  state "Conflict, saved rallies set aside" as Conflict
```

### What happens on every tap

1. Build the event with the next sequence number (the last one used on this device for this match, plus 1).
2. Write it to the queue in storage. If the write fails, stop: the tap is refused with a visible error and the score does not change.
3. Show the new score from the replay of the accepted log plus the queue (SYS-015), with a short haptic where the device has one.
4. Send every event from the first one not yet accepted, in order, in one batch (at most 200, `SubmitScoreInput`).
5. When the server answers with its `lastSeq`, remove the events up to that number from the queue.

### Transitions

| From | Event | Guard | Who | To | Side effects |
|---|---|---|---|---|---|
| Online | Tap a side | The match is `live`; this device holds the scorer; the match is not already over | referee | Online | Steps 1 to 5. Server: rally stored. Realtime: `match:{id}` `score`. The public view changes within seconds (proposal §10) |
| Online | A send fails, or the connection drops | None | system | Offline | The indicator reads Offline. Nothing is lost: the event is already in storage |
| Offline | Tap a side | As above | referee | Offline | Steps 1 to 3 only. The indicator reads "Offline, N saved" with the new count (walkthrough p.23). The public view does not change |
| Offline | Undo | At least one rally exists | referee | Offline | If the last event was never sent, it is removed from the queue and its number is free again. If it was sent, or a send was tried and not answered, an undo event with the next number is queued instead |
| Offline | Reload, or the browser restarts | None | referee | Offline | The queue is read back from storage; the same score and count are shown (REF-007, REF-012) |
| Offline | Connection back: the browser reports online, the tab regains focus, or the scorer starts | The queue is not empty | system | Syncing | Step 4. The indicator reads Syncing |
| Syncing | The server accepts the batch | Each event's key (match, `clientId`, sequence number) is new, or the same as one already stored (then it is skipped, not applied twice) | system | Synced when the queue is empty | Server: events applied once, in order. Realtime: `match:{id}` `score` for each. The indicator reads Synced and a message gives the number sent ("Sent 2 saved rallies") |
| Syncing | The server reports a gap [`sequence_gap`] | None | system | Syncing | The client sends again from the server's `lastSeq` plus 1 |
| Syncing | The connection drops again | None | system | Offline | Events not yet accepted stay in the queue, in order |
| Syncing | The server refuses because the match is `completed`, was corrected, or the scorer moved [`match_locked`, `scorer_locked`, `forbidden`] | None | system | Conflict | The unsent events are set aside, not applied and not deleted. The scorer says the organiser changed the match, how many rallies were not sent, and shows the organiser's result |
| Synced | A moment later | None | system | Online | The indicator reads Online |
| Online | Confirm result | The match is over; the queue is empty [`invalid_state`] | referee | Online, match `completed` | Machine 2. Confirm is never queued: it needs a connection |

### Indicator

| State | Text | Confirm result |
|---|---|---|
| Online | "Online" | Offered once the match is over |
| Offline | "Offline", and "N rallies saved on this phone. They send when the signal is back." | Not offered |
| Syncing | "Syncing" | Not offered |
| Synced | "Synced. Viewers see the latest score." | Offered once the match is over |
| Conflict | That the organiser changed the match, and how many rallies were not sent | Not offered: the match is already completed |

### Invariants

1. Storage first: no tap is shown as scored unless it is saved on the device.
2. Sequence numbers rise by one for each match and device; the server applies every event exactly once and in order, whatever is resent (`src/contract/match.ts`).
3. The referee's screen is always the replay of the accepted log plus the queue; the public sees the accepted log only.
4. The queue survives a reload, a closed browser and a restart of the device.
5. One device scores a match at a time; a second device is refused with `scorer_locked` and sees the match as being scored (REF-012).
6. A result can be confirmed only when the queue is empty.
7. The organiser's change wins a conflict: saved rallies are never applied on top of a completed or corrected match (L-12).
8. An undo, a time-out and every official-rules event have their own numbers, so they replay in the right place: a technical foul logged before or after a rally gives the order of Case 6-22.
9. "Undo to …" removes only rallies; penalties and time-outs taken meanwhile stay (Case 3-26).

### Edge cases

- **The match ends while offline:** the scorer shows the match as over and takes no more taps; Confirm result waits for Synced.
- **A send whose answer is lost:** the event may have been stored. The client resends it with the same number; the server skips it. This is why an event that was ever sent is undone by an undo event, never by deletion.
- **The same key with a different body** [`idempotency_mismatch`]: the client stops sending, keeps the queue and shows an error to report; it never guesses.
- **Storage is full or blocked:** taps are refused with a visible error, so the referee can fall back to paper before rallies are lost.
- **The PIN session ends while offline** (the day rolls over, or the organiser set a new PIN): the flush fails with `unauthenticated`; the queue is kept, the referee enters the PIN again and the flush goes on.
- **The organiser moved the match to another court meanwhile:** this referee no longer has the match; the flush ends in Conflict.
- **The device's clock is wrong:** order comes from the sequence numbers. The `at` time of an event is shown in the feed and decides nothing.
- **Two tabs of the scorer on one device:** only one tab scores; the other is read-only (**default**), because both would share the queue and its numbers.
- **No background sync:** iOS has none (research section 3), so the flush runs on the online event, on focus and when the scorer starts. Where the browser has it, it is an extra, not a requirement.
- **The other device died:** see open point 8 for when its lock is released.

---

## Open points

Defaults used above that no source decides. Each needs an answer from the owner before the feature that depends on it is marked done.

| # | Machine | Question | Default used here |
|---|---|---|---|
| 1 | Entry | Does a waitlisted entry pay when it joins or when it is promoted? Audit question 19 orders the list "by payment time"; the contract creates a waitlist entry before any order | No payment on joining; the order of the list is the time of joining; a promoted entry pays then |
| 2 | Entry | Which entries hold a place? | A place is taken when the payment is captured (or on submit when the fee is off): `pending_partner` within its hold, `seeking_partner`, `pending_review` and `confirmed` hold one; `pending_payment` and `waitlist` do not. Capacity is checked again at capture |
| 3 | Tournament | When the closing date passes, is step 3 done by itself? | Entries read as closed for the public; the organiser still chooses Close entries before the draw |
| 4 | Lineup window | If one lineup is missing at the start, does the other team's lineup get shown? | No: lineups are shown to both teams only when both are locked |
| 5 | Lineup window | A rejected lineup that is not replaced by the start | It stands (C-25 as written); the organiser's remedy is a walkover or a correction |
| 6 | Match | Does moving one match of a league tie move the whole tie? | Yes: the tie's start and court move, and all its matches with it |
| 7 | Match | Can a walkover be awarded on a live match, and can a live match change court? | Yes to both, as in the prototype's match control |
| 8 | Match, Queue | When is a scorer lock released, and how is a takeover logged? | On closing the scorer, after 60 seconds without contact from the device, or when an organiser takes over. A takeover needs a new audit action in the contract |
| 9 | Entry | Can an invited partner decline? | No action; the hold runs out after 48 hours, or the organiser changes the partner |
| 10 | Tournament | Cancelling a tournament: who is told, what is refunded | Not built |
| 11 | Tournament | What turns `upcoming` into `live` | The first day's date, or the first match started, whichever comes first |
| 12 | Match | A correction that changes a knockout winner after the next round was played | Nothing is changed automatically; the later match is flagged for the organiser |
