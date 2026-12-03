/**
 * The "Pickleball rules" guide (PLAY-041, D-20), in FLEXON's own words. Generated once from
 * docs/rules/pickleball-guide.md: edit that file and regenerate, or edit here and copy the change back.
 * The FLEXON section follows D-21 (official tie-breaks) and D-22 (official late arrival), which came after that file.
 * Inline: **bold**; rule numbers in brackets, such as (7.E), are rule numbers of the 2026 USA Pickleball rulebook.
 */
export type GuideListItem = { text: string; indent?: boolean };
export type GuideBlock =
  | { kind: 'p'; text: string }
  | { kind: 'ul' | 'ol'; items: GuideListItem[] }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'diagram'; ids: string[] };
export type GuideItem = { id: string; title: string; blocks: GuideBlock[] };
export type GuideSection = { id: string; title: string; blocks: GuideBlock[]; items: GuideItem[] };

export const officialRules = {
  usa: 'https://usapickleball.org/rules/',
  gpf: 'https://globalpickleballfederation.org/docs/GPF-Rulebook-2026-edition.pdf',
} as const;

export const guideSections: GuideSection[] = [
  {
    id: 'about',
    title: 'About these rules',
    blocks: [
      {
        kind: 'p',
        text: "Pickleball's rules are written by USA Pickleball and updated every year. In India, the Indian Pickleball Association uses the same rulebook through the Global Pickleball Federation. This guide explains the 2026 edition in plain words. If this guide and the rulebook ever disagree, the rulebook wins.",
      },
    ],
    items: [],
  },
  {
    id: 'court',
    title: 'The court and equipment',
    blocks: [],
    items: [
      {
        id: 'court-the-court',
        title: 'The court',
        blocks: [
          {
            kind: 'diagram',
            ids: ['D1'],
          },
          {
            kind: 'ul',
            items: [
              {
                text: 'A pickleball court is 6.10 m wide and 13.41 m long (20 × 44 ft). Singles and doubles use the same court (3.A.1).',
              },
              {
                text: 'The net is 91.4 cm high at the sides and 86.4 cm in the middle (36 and 34 inches) (3.B.6, 3.B.7).',
              },
              {
                text: 'Each side has a **non-volley zone**, usually called **the kitchen**: the 2.13 m (7 ft) strip next to the net (3.A.4.c). Its lines are part of it.',
              },
              {
                text: 'Behind the kitchen, a **centreline** splits each side into a right and a left **service court** (3.A.4.d, 3.A.4.f).',
              },
              {
                text: 'Lines are part of the court, so a ball touching a line is in (3.A.2, 8.B). The one exception is the kitchen line on the serve: see below.',
              },
            ],
          },
        ],
      },
      {
        id: 'court-paddle-and-ball',
        title: 'Paddle and ball',
        blocks: [
          {
            kind: 'ul',
            items: [
              {
                text: 'Use a paddle from the USA Pickleball approved list. Length plus width must be 61 cm (24 in) or less, and length at most 43 cm (17 in) (3.D, 18.A). Some Indian events, such as the IPA Juniors Nationals 2026, also accept paddles approved by UPA-A.',
              },
              {
                text: 'The ball is a plastic ball with holes, from the approved list. The organiser picks the tournament ball (3.C, 16.G).',
              },
              {
                text: 'A paddle with holes, cracks, rubber, sandpaper or anything added for extra spin is not allowed (3.D.5).',
              },
            ],
          },
        ],
      },
      {
        id: 'court-what-to-wear',
        title: 'What to wear',
        blocks: [
          {
            kind: 'ul',
            items: [
              {
                text: 'Non-marking court shoes (18.B.2).',
              },
              {
                text: "Avoid clothes close to the ball's colour (rulebook principles, 18.B.3).",
              },
              {
                text: 'No earphones or earbuds during a match (18.D).',
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'rally',
    title: 'How a rally works',
    blocks: [],
    items: [
      {
        id: 'rally-the-serve',
        title: 'The serve',
        blocks: [
          {
            kind: 'diagram',
            ids: ['D3'],
          },
          {
            kind: 'ol',
            items: [
              {
                text: 'Stand behind the baseline, between the centreline and the sideline of your side. At least one foot must be on the ground. Neither foot may touch the court or the baseline (7.A).',
              },
              {
                text: "Serve **diagonally**, to the opponent's service court opposite you. The ball must clear the kitchen, including its line, and land in that court. Landing on the centreline, sideline or baseline is in (7.E, 8.C).",
              },
              {
                text: 'If the serve clips the net and lands in the right court, it is good. Play on. There are no "lets" on the serve (7.E).',
              },
              {
                text: 'You get one try. A missed serve is a fault.',
              },
            ],
          },
          {
            kind: 'p',
            text: 'There are two ways to serve:',
          },
          {
            kind: 'ul',
            items: [
              {
                text: '**Volley serve:** hit the ball out of the air with an upward swing. At contact the paddle head must not be above your wrist and the ball must be below your waist (7.C).',
              },
              {
                text: '**Drop serve:** drop the ball from where your hand naturally holds it, let it bounce, then hit it. Do not throw or push it down. It may bounce any number of times, anywhere (7.D).',
              },
            ],
          },
          {
            kind: 'p',
            text: 'For both: release the ball with one hand or from the paddle, and do not spin it with your fingers. The paddle may add spin when it hits the ball (7.B.2).',
          },
          {
            kind: 'p',
            text: 'You have 10 seconds to serve after the score is called (6.D).',
          },
        ],
      },
      {
        id: 'rally-the-two-bounce-rule',
        title: 'The two-bounce rule',
        blocks: [
          {
            kind: 'diagram',
            ids: ['D4'],
          },
          {
            kind: 'ul',
            items: [
              {
                text: 'The receiver must let the serve bounce before hitting it.',
              },
              {
                text: 'The serving side must then let the return bounce before hitting it.',
              },
              {
                text: 'After those two bounces, anyone may volley (hit the ball before it bounces) or play it off the bounce (10.A).',
              },
            ],
          },
        ],
      },
      {
        id: 'rally-the-kitchen-non-volley-zone',
        title: 'The kitchen (non-volley zone)',
        blocks: [
          {
            kind: 'diagram',
            ids: ['D2'],
          },
          {
            kind: 'ul',
            items: [
              {
                text: 'You may not volley while touching the kitchen or its line. That includes your feet, your paddle or anything you are wearing (11.A.1).',
              },
              {
                text: 'If your volley carries you into the kitchen, even after the ball is dead, it is still a fault (11.A.2). This is called **momentum**.',
              },
              {
                text: 'You can stand in the kitchen at any time, and you can play a ball that has bounced from inside it. Before your next volley, get both feet back outside the kitchen (11.A.3).',
              },
              {
                text: 'The kitchen is flat. It does not reach up into the air: you may volley over it as long as you are not touching it (3.A.4.c).',
              },
            ],
          },
        ],
      },
      {
        id: 'rally-faults',
        title: 'Faults',
        blocks: [
          {
            kind: 'p',
            text: 'A fault ends the rally. The side that commits it loses the rally (Section 2, "Fault"). Common faults:',
          },
          {
            kind: 'ul',
            items: [
              {
                text: 'The ball lands out, or does not cross the net (10.C.1, 10.C.2).',
              },
              {
                text: 'The ball bounces twice on your side before you hit it (10.B).',
              },
              {
                text: 'Breaking the two-bounce rule (10.A).',
              },
              {
                text: 'A kitchen fault (11.A).',
              },
              {
                text: 'The ball hits you or your clothes (anything except your paddle or the paddle hand) (10.C.3). This is a fault even if the ball was going out.',
              },
              {
                text: 'Touching the net or its posts while the ball is in play (13.G).',
              },
              {
                text: 'Reaching over the net to hit a ball before it has crossed to your side (13.F).',
              },
              {
                text: 'Both partners hitting the ball, or a double hit that is not one continuous stroke (10.D).',
              },
              {
                text: "A serve that lands in the kitchen, in the wrong court or out (7.E). A serve that hits the receiver's partner before landing is a fault on the receiving side (7.E.5).",
              },
            ],
          },
        ],
      },
      {
        id: 'rally-replays',
        title: 'Replays',
        blocks: [
          {
            kind: 'p',
            text: 'Some things stop a rally without a winner. The rally is played again with the same score and server (Appendix A.2):',
          },
          {
            kind: 'ul',
            items: [
              {
                text: 'A **hinder**: something outside the players gets in the way, such as a ball rolling in from the next court (9.C).',
              },
              {
                text: 'The wrong player was about to serve or receive and play was stopped to fix it (5.C.1.a).',
              },
              {
                text: 'A wrong score was called and play stopped before the return of serve (6.F.1).',
              },
              {
                text: 'A broken ball spoiled the rally (10.G.1).',
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'scoring',
    title: 'Scoring',
    blocks: [],
    items: [
      {
        id: 'scoring-side-out-scoring-in-doubles-step-by-step',
        title: 'Side-out scoring in doubles, step by step',
        blocks: [
          {
            kind: 'diagram',
            ids: ['D5', 'D6'],
          },
          {
            kind: 'p',
            text: 'In side-out scoring, **only the serving side can score** (4.A).',
          },
          {
            kind: 'ol',
            items: [
              {
                text: "The score has **three numbers**: your side's score, the other side's score, then the **server number**, 1 or 2 (6.B.2).",
              },
              {
                text: 'Each side has two servers. When you win a rally on your serve, you score a point. You and your partner swap sides, and the same player serves again from the other side (5.B.5).',
              },
              {
                text: 'When your side loses a rally on serve, the serve passes to your partner, the **second server**. The second server serves from wherever they are standing (5.B.6).',
              },
              {
                text: 'When the second server loses a rally, it is a **side out**: the serve goes to the other team (5.B.6).',
              },
              {
                text: 'After a side out, the player standing on the **right** serves first (5.B.2).',
              },
              {
                text: '**The first-serve exception.** At the start of each game, the team that serves first only gets one server. That is why every game starts at **"0–0–2"**: they begin as if already on their second server (5.B, 6.B.2).',
              },
              {
                text: "**Where you stand.** Each team names a **starting server** for the game. When your team's score is even (0, 2, 4 ...), your starting server stands on the right. When it is odd, they stand on the left. Their partner is on the other side. This is true when serving and when receiving (5.B.3). If you lose track, check your team's score and where your starting server is.",
              },
            ],
          },
        ],
      },
      {
        id: 'scoring-worked-example-a-doubles-score-call-sequence',
        title: 'Worked example: a doubles score call sequence',
        blocks: [
          {
            kind: 'p',
            text: 'Blue team: Asha (starting server) and Bina. Gold team: Chetan (starting server) and Dev. Blue won the toss and chose to serve.',
          },
          {
            kind: 'table',
            head: ['Rally', 'Who serves, from where, to whom', 'What happens', 'Next call'],
            rows: [
              [
                'Before the first serve',
                'Asha will serve from the right, to Chetan',
                "Asha is Blue's starting server and Blue's score is 0 (even), so she stands on the right",
                '"0–0–2"',
              ],
              [
                '1',
                'Asha, right, to Chetan',
                'Blue win the rally: point. Asha and Bina swap sides',
                '"1–0–2"',
              ],
              [
                '2',
                'Asha, left, to Dev',
                'Blue lose the rally. This was the start-of-game single server, so it is a side out',
                '"0–1–1"',
              ],
              [
                '3',
                'Chetan, right, to Bina',
                "Gold's score is 0 (even), so Chetan is on the right and serves first. Blue's score is 1 (odd), so Asha is on the left and Bina receives. Gold win: point. Chetan and Dev swap",
                '"1–1–1"',
              ],
              [
                '4',
                'Chetan, left, to Asha',
                'Gold lose the rally. The serve passes to Dev, the second server',
                '"1–1–2"',
              ],
              ['5', 'Dev, right, to Bina', 'Gold win: point. Dev and Chetan swap', '"2–1–2"'],
              ['6', 'Dev, left, to Asha', 'Gold lose the rally: side out', '"1–2–1"'],
              [
                '7',
                'Bina, right, to Chetan',
                "Blue's score is 1 (odd), so Asha is on the left and Bina, on the right, serves first. Gold's score is 2 (even), so Chetan is on the right and receives",
                '...',
              ],
            ],
          },
          {
            kind: 'p',
            text: 'Notice rally 7: the first server after a side out is not always the starting server. It is whoever is on the right.',
          },
        ],
      },
      {
        id: 'scoring-singles-side-out-scoring',
        title: 'Singles, side-out scoring',
        blocks: [
          {
            kind: 'ul',
            items: [
              {
                text: 'Only the server scores (4.A). The call has **two numbers**: server\'s score, then receiver\'s score. A game starts "0–0" (6.B.1).',
              },
              {
                text: "When the server's score is even, serve from the right. When it is odd, serve from the left (5.A.1).",
              },
              {
                text: 'Win a rally on serve: a point, and serve again from the other side. Lose it: side out (5.A.2, 5.A.3).',
              },
            ],
          },
        ],
      },
      {
        id: 'scoring-rally-scoring',
        title: 'Rally scoring',
        blocks: [
          {
            kind: 'p',
            text: 'Rally scoring is allowed in tournaments as a provisional rule in 2026 (14.A, 15.C.2).',
          },
          {
            kind: 'ul',
            items: [
              {
                text: '**Every rally scores a point**, whoever served (14.A.2).',
              },
              {
                text: "The call has **two numbers**, server's score first, in singles and in doubles (14.A.3).",
              },
              {
                text: 'In doubles each side has **one server per turn**. Lose a rally on serve and it is a side out, and the other side also gets the point (14.A.5).',
              },
              {
                text: "After a side out, the player on the right for the team's score serves, using the same even and odd positions as side-out scoring (14.A.4, 5.B.3).",
              },
              {
                text: 'The receiving side can win the game by winning a rally. The old rule that you could only win the game on your serve was removed in 2026 (14.A.2).',
              },
            ],
          },
          {
            kind: 'p',
            text: 'Example: Blue lead 5–4 and Asha serves. Gold win the rally. Gold now have 5 and serve. Gold\'s score is odd, so their starting server Chetan stands on the left and Dev, on the right, serves. The call is "5–5".',
          },
        ],
      },
      {
        id: 'scoring-how-long-a-game-is',
        title: 'How long a game is',
        blocks: [
          {
            kind: 'ul',
            items: [
              {
                text: 'Games are played to 11, 15 or 21, and must be won by 2 (15.C). At 10–10 in a game to 11, play goes on until one side leads by 2.',
              },
              {
                text: 'A match is one game, best of 3 or best of 5 (15.C).',
              },
              {
                text: 'Some team events allow **win by 1** (15.C). In Indian events this is often called a **golden point**: at 10–10 (or 14–14) the next rally wins the game.',
              },
            ],
          },
        ],
      },
      {
        id: 'scoring-wrong-server-wrong-receiver-wrong-score',
        title: 'Wrong server, wrong receiver, wrong score',
        blocks: [
          {
            kind: 'ul',
            items: [
              {
                text: 'Before the serve, you may ask the opponent or the referee who should serve, who should receive, where players should stand, and the score. They must tell you (5.C, 20.A, 20.B).',
              },
              {
                text: 'If the wrong player serves or receives and someone stops play straight away, the rally is replayed (5.C.1.a). If you stop play and you are wrong, you lose the rally (5.C.1.b).',
              },
              {
                text: 'If nobody notices until the rally is over, the result stands (5.C.2).',
              },
              {
                text: 'If a wrong score is called, stop play before the return of serve to have it fixed and replayed. After the rally, the result stands and the score is put right before the next serve (6.F).',
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'ends',
    title: 'Switching ends and timeouts',
    blocks: [],
    items: [
      {
        id: 'ends-switching-ends',
        title: 'Switching ends',
        blocks: [
          {
            kind: 'diagram',
            ids: ['D7'],
          },
          {
            kind: 'ul',
            items: [
              {
                text: 'Players change ends **after every game**, and the other side serves first in the next game. The break between games is up to 2 minutes (21.F).',
              },
              {
                text: 'In a **one-game match** or the **deciding game** (game 3 of 3, game 5 of 5), players also change ends in the middle of the game when the first side reaches (21.B):',
              },
              {
                text: '**6** in a game to 11',
                indent: true,
              },
              {
                text: '**8** in a game to 15',
                indent: true,
              },
              {
                text: '**11** in a game to 21',
                indent: true,
              },
              {
                text: 'The same server serves after the change. It takes up to 1 minute and is not a timeout (21.B.4, 21.B.5).',
              },
              {
                text: 'If everyone forgets, change ends as soon as someone notices. Nobody loses a point (21.B.7).',
              },
            ],
          },
        ],
      },
      {
        id: 'ends-timeouts',
        title: 'Timeouts',
        blocks: [
          {
            kind: 'ul',
            items: [
              {
                text: 'Each side gets **2 timeouts per game** in games to 11 or 15, and **3** in games to 21. Each lasts up to 1 minute (21.A, 21.A.5).',
              },
              {
                text: 'Call a timeout between rallies, before the serve, clearly by voice or hand signal. Calling one after the serve is hit is a fault (21.A.2).',
              },
              {
                text: 'The referee gives a 15-second warning, then calls "time in" and the score (17.D.16).',
              },
              {
                text: 'Coaching from anyone except your partner is only allowed during timeouts and between games (20.G).',
              },
              {
                text: '**Medical timeout:** one per player per match, up to 15 minutes once medical help arrives (21.C).',
              },
              {
                text: 'The referee can also stop play for an injury, blood on court, a wet court or broken equipment. These do not use your timeouts (21.D, 21.E).',
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'calls',
    title: 'Line calls and etiquette',
    blocks: [],
    items: [
      {
        id: 'calls-line-calls',
        title: 'Line calls',
        blocks: [
          {
            kind: 'ul',
            items: [
              {
                text: 'In most matches, **players call the lines on their own end**. In doubles either partner may call (8.A).',
              },
              {
                text: 'Call a ball **out** only when you clearly see space between the ball and the line. If you are not sure, it is **in** (8.D, 8.E).',
              },
              {
                text: 'Call it straight away, by voice, by hand signal or both (8.F).',
              },
              {
                text: 'If you and your partner disagree, the ball is **in** (8.H).',
              },
              {
                text: 'You may ask the opponent to make your call for you. Their answer stands (8.I).',
              },
              {
                text: 'Never ask spectators (8.J).',
              },
              {
                text: 'In refereed matches, the referee calls kitchen faults and serve foot faults. You may appeal a rally-ending line call to the referee before the next serve. If the referee overrules your "out" call, your side loses the rally (19.A.1, 19.D, 19.F.1).',
              },
            ],
          },
        ],
      },
      {
        id: 'calls-etiquette',
        title: 'Etiquette',
        blocks: [
          {
            kind: 'p',
            text: 'From the USA Pickleball Sportsmanship Guide, in short:',
          },
          {
            kind: 'ul',
            items: [
              {
                text: 'Treat players, officials and spectators with respect. Meet at the net after each game. Thank the referee.',
              },
              {
                text: 'Call faults on yourself and your partner, even if the other side did not see.',
              },
              {
                text: 'Give the opponent the benefit of the doubt on every close call.',
              },
              {
                text: 'Never throw your paddle or hit the ball in anger.',
              },
              {
                text: 'If a ball from your court rolls onto another court, shout "ball" if anyone could get hurt.',
              },
            ],
          },
        ],
      },
      {
        id: 'calls-conduct-penalties-in-tournaments',
        title: 'Conduct penalties in tournaments',
        blocks: [
          {
            kind: 'ul',
            items: [
              {
                text: 'Bad language, arguing, throwing a paddle or delaying the game can earn a **warning** (22.B).',
              },
              {
                text: "A **technical foul** takes a point off your side's score, or gives the other side a point if you have none (22.D, 22.E).",
              },
              {
                text: 'Repeated penalties can cost you the **game** and then the **match** (22.F, 22.I).',
              },
              {
                text: 'Serious misconduct can get a player removed from the tournament (22.L).',
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'mistakes',
    title: 'Common mistakes',
    blocks: [
      {
        kind: 'ul',
        items: [
          {
            text: '**Forgetting the server number.** In side-out doubles the call has three numbers. "4–2" is not enough: it is "4–2–1" or "4–2–2".',
          },
          {
            text: "**Serving from the wrong side.** Check your team's score: even, the starting server is on the right; odd, on the left.",
          },
          {
            text: '**Volleying the return of serve.** The serving side must let the return bounce (10.A.2).',
          },
          {
            text: '**Volleying with a toe on the kitchen line.** The line is part of the kitchen (3.A.4.c, 11.A.1).',
          },
          {
            text: '**Falling into the kitchen after a volley.** Momentum counts, even after the rally ended (11.A.2).',
          },
          {
            text: '**Thinking a ball on the kitchen line is in on the serve.** On the serve it is out (8.C). On any other shot it is in.',
          },
          {
            text: '**Letting a ball hit you because "it was going out".** It is your fault the moment it touches you (10.C.3).',
          },
          {
            text: '**Spinning the ball with your fingers on the serve.** Not allowed. Spin from the paddle is fine (7.B.2).',
          },
          {
            text: '**Expecting a let on a net serve.** There is none. If it lands in, play on (7.E).',
          },
          {
            text: '**Calling "out" when unsure.** If you did not see space, the ball is in (8.E).',
          },
          {
            text: '**Calling a timeout after the serve.** That is a fault (21.A.2.a).',
          },
        ],
      },
    ],
    items: [],
  },
  {
    id: 'glossary',
    title: 'Glossary',
    blocks: [
      {
        kind: 'ul',
        items: [
          {
            text: '**Baseline:** the back line of the court.',
          },
          {
            text: '**Centreline:** the line that splits the service courts into right and left.',
          },
          {
            text: '**Dead ball:** the rally is over.',
          },
          {
            text: "**Dink:** a soft shot that drops into the opponent's kitchen. A playing term, not a rule.",
          },
          {
            text: '**Double bounce:** the ball bouncing twice on one side before it is hit. A fault.',
          },
          {
            text: '**Drop serve:** a serve hit after the ball is dropped and has bounced.',
          },
          {
            text: '**End change:** the sides swapping ends of the court.',
          },
          {
            text: '**Fault:** a broken rule that ends the rally against you.',
          },
          {
            text: '**First server, second server:** in side-out doubles, the order in which partners serve after a side out.',
          },
          {
            text: '**Forfeit:** a game or match given to the opponent because of a rule, such as arriving late or conduct penalties.',
          },
          {
            text: '**Golden point:** a deciding rally at a tied score (for example 10–10) when a game is played to win by 1.',
          },
          {
            text: '**Hinder:** something outside the players that spoils a rally. The rally is replayed.',
          },
          {
            text: '**Kitchen:** the non-volley zone, 2.13 m (7 ft) from the net on each side.',
          },
          {
            text: '**Momentum:** the movement that carries you on after a volley. If it takes you into the kitchen, it is a fault.',
          },
          {
            text: '**Rally scoring:** every rally scores a point.',
          },
          {
            text: '**Replay:** the rally is played again with no change to score or server.',
          },
          {
            text: '**Retirement:** a player or team stopping a match in progress. The opponent wins.',
          },
          {
            text: '**Score call:** the score spoken before each serve: two numbers, or three in side-out doubles.',
          },
          {
            text: '**Service court:** the box the serve must land in, diagonally opposite the server.',
          },
          {
            text: '**Side out:** the serve passing to the other side.',
          },
          {
            text: '**Side-out scoring:** only the serving side can score.',
          },
          {
            text: '**Starting server:** in doubles, the player each team names to serve first in a game. Their position tells you where everyone stands.',
          },
          {
            text: '**Technical foul:** a conduct penalty that costs a point.',
          },
          {
            text: '**Technical warning:** a conduct penalty with no point lost. A second one becomes a technical foul.',
          },
          {
            text: '**Timeout:** a break of up to 1 minute that a side can call.',
          },
          {
            text: '**Two-bounce rule:** the serve and the return must each bounce before being hit.',
          },
          {
            text: '**Volley:** hitting the ball before it bounces.',
          },
          {
            text: '**Volley serve:** a serve hit out of the air with an upward swing.',
          },
          {
            text: "**Walkover:** FLEXON's word for a match given to one side because the other did not turn up. The rulebook calls it a forfeit.",
          },
          {
            text: '**Withdrawal:** pulling out of all remaining matches in a category.',
          },
        ],
      },
    ],
    items: [],
  },
  {
    id: 'flexon',
    title: 'Rules in FLEXON tournaments',
    blocks: [
      {
        kind: 'p',
        text: "FLEXON tournaments follow the official rulebook on court. These are FLEXON's standard settings. The organiser can change them for a tournament or a category, so **the Rules tab of every tournament shows the settings that apply there**.",
      },
      {
        kind: 'table',
        head: ['', 'FLEXON standard setting'],
        rows: [
          ['Doubles', 'Best of 3 games to 11, side-out scoring. Each game starts "0–0–2"'],
          ['Singles', 'One game to 15, rally scoring'],
          ['Winning a game', 'By 2 points'],
          ['Timeouts', '2 per side per game, 1 minute each'],
          [
            'Late arrival',
            'Counted from the call: the organiser can give a game forfeit at 10 minutes and a match forfeit at 15 (at 10 in a one-game match). It is never given automatically (18.F)',
          ],
          ['Group table', '2 table points for a win'],
          [
            'Ties in the table',
            'Matches won, then head to head among all tied teams, point difference over all games, point difference in head-to-head games, point difference against the next-highest team, then points scored. Game difference is not used (15.B.4)',
          ],
          ['Knockout', 'Group winners play runners-up from another group'],
          [
            'League ties',
            'Lineups open 30 minutes before the tie and close at the start, and move with the tie',
          ],
          [
            'Results',
            'The referee confirms the result. Only the organiser can correct it, and every correction is recorded',
          ],
        ],
      },
    ],
    items: [
      {
        id: 'flexon-where-flexon-differs-from-the-rulebook',
        title: 'Where FLEXON differs from the rulebook',
        blocks: [
          {
            kind: 'ul',
            items: [
              {
                text: "**Timeouts in games to 21.** The rulebook allows 3 (21.A). FLEXON's standard setting is 2.",
              },
            ],
          },
        ],
      },
    ],
  },
];

/** Labels and accessible text of the guide's diagrams (docs/rules/guide-diagrams.md, D1 to D8). Written by hand. */
export const guideDiagrams = {
  d1: {
    alt: 'Pickleball court, 6.10 by 13.41 metres. A 2.13 metre kitchen on each side of the net. Behind each kitchen, a right and a left service court, each 3.05 by 4.57 metres. The net is 91.4 centimetres high at the sides and 86.4 in the middle.',
    recommended: 'Recommended space 10.36 × 19.5 m (34 × 64 ft)',
    minimum: 'Minimum 9.14 × 18.29 m',
    width: '6.10 m (20 ft)',
    length: '13.41 m (44 ft)',
    kitchenDepth: '2.13 m (7 ft)',
    serviceDepth: '4.57 m (15 ft)',
    serviceWidth: '3.05 m (10 ft)',
    kitchen: 'Kitchen',
    nonVolley: '(non-volley zone)',
    right: 'Right',
    left: 'Left',
    serviceCourt: 'service court',
    baseline: 'Baseline',
    sideline: 'Sideline',
    centreline: 'Centreline',
    net: 'Net',
    netAlt: 'The net from the side: 91.4 centimetres high at the sidelines, dipping to 86.4 in the middle.',
    netSides: '91.4 cm (36 in) at the sides',
    netMiddle: '86.4 cm (34 in) in the middle',
  },
  d2: {
    alt: 'The kitchen is the 2.13 metre zone next to the net, including its line. Volleying while touching it, or stepping into it from a volley, is a fault. You may stand in it to hit a ball that has bounced. It is flat, so volleying over it is allowed.',
    line: 'The line is part of the kitchen',
    ok: 'Volley: OK',
    toe: 'Toe on the line while volleying: fault',
    bounced: 'Ball has bounced: OK to hit from the kitchen',
    flat: 'The kitchen is flat: volleying over it is fine if you are not touching it',
    momentum: 'Momentum carries you in after the volley: fault, even after the rally',
    top: 'From above',
    side: 'From the side',
  },
  d3: {
    alt: 'The server stands behind the baseline on one side of the centreline and serves diagonally across the net. The ball must clear the kitchen and land in the opposite service court. Landing on the baseline, sideline or centreline is in; on the kitchen line it is out.',
    from: 'Serve from here: behind the baseline, between the lines extended',
    target: 'Serve must land here',
    in: 'In',
    out: 'Out on the serve',
    footGood: 'Behind the line: good',
    footFault: 'Foot on the line: fault',
  },
  d4: {
    alt: 'Step 1: the serve must bounce before it is returned. Step 2: the return must bounce before the serving side hits it. Step 3: after that, players may volley. Volleying the return of serve is a fault.',
    steps: ['1. Serve. It must bounce.', '2. Return. It must bounce too.', '3. Now anyone may volley.', 'Volleying the return of serve: fault.'],
  },
  d5: {
    alt: 'In singles, serve from the right when your score is even, and from the left when it is odd.',
    even: 'Your score 4 (even): serve from the right',
    odd: 'Your score 7 (odd): serve from the left',
  },
  d6: {
    altA: "In doubles, the team's starting server stands on the right when the team's score is even and on the left when it is odd. The partner stands on the other side.",
    altB: 'Worked example of seven doubles rallies. The table below gives the same sequence as text.',
    even: 'Even: starting server on the right',
    odd: 'Odd: starting server on the left',
    receiving: 'The same is true when receiving.',
    panels: ['Start', 'After 1', 'After 2', 'After 3', 'After 4', 'After 5', 'After 6'],
  },
  d7: {
    alt: 'Players change ends after every game. In a one-game match or a deciding game they also change ends when the first side reaches 6 in a game to 11, 8 in a game to 15, or 11 in a game to 21.',
    gameTo: (n: number) => `Game to ${n}`,
    change: 'Change ends',
    caption: 'Only in a one-game match or the deciding game. The same player keeps serving. Up to 1 minute.',
    game: (n: number) => `Game ${n}`,
    between: 'Change ends, 2 min break',
  },
  d8: {
    alt: "A doubles score call has three numbers: serving side's score, receiving side's score, and the server number. Singles and rally scoring use two numbers: server's score, then receiver's.",
    serving: 'Serving side',
    receiving: 'Receiving side',
    server: 'Server 1 or 2',
    serverScore: "Server's score",
    receiverScore: "Receiver's score",
    note: 'Singles, and all rally scoring',
  },
} as const;
