# src/api/hooks

What views use to read and write. Nothing outside `src/api` imports an adapter, the seed or an engine. `ApiProvider` (client, query cache, device storage) is mounted once in `app/_layout.tsx`.

## The three hooks

Typed by `apiSpec`, so every method of the client is covered and a method added to the contract needs nothing here.

```tsx
const match = useApiQuery('matches', 'get', { matchId });               // data, error, isPending
const list = useApiInfiniteQuery('matches', 'list', { tournamentId });  // data.pages[n].items, fetchNextPage, hasNextPage
const move = useApiMutation('matches', 'move');                         // move.mutateAsync(input), move.isPending, move.error
```

- **Input** is what the schema takes in: plain strings for ids, so a route param fits. **Output** is what the schema puts out.
- **Errors are typed.** `error` is an `ApiFailure` with `code`, `field`, `params` and `message`. Show the state for the code (`forbidden`, `entries_closed`, `schedule_clash` with `params.matchId`); put `field` errors on the form field.
- **Keys** are `[namespace, method, input]`, built only by `queryKeys` in `keys.ts`.
- **Realtime.** While a query is mounted it listens to the channels its input names (`matchId`, `tournamentId`, `court`, `teamId`) and those of the session (alerts, the organiser's two channels). A score is patched into every cached match, list and court; an unread count is patched; anything else refetches that query. Pass `{ live: false }` to switch it off. After a gap in the connection everything is read again.
- **Writes** refetch what they can have changed (`STALE_AFTER` in `keys.ts`). `alerts.markRead`, `alerts.follow` and `alerts.unfollow` show at once and are put back if refused.
- `useChannel(channel, handler)` listens to one channel for what no query covers; give it a stable `handler` (`useCallback`).

## Session and follows

- `useSession()`: `session` (undefined until known, null when logged out), and the mutations `requestCode`, `resendCode`, `verifyCode`, `loginReferee`, `switchRole`, `logout`. The last session is kept in `src/storage`, so a reload paints the right view at once. A change of session resets every cached read. `demoCodeHint` is there only on the mock: show the labelled demo helper when it is defined.
- `useFollows()`: `follows`, `isFollowingMatch(id)`, `followOf(tournamentId)`, `follow`, `unfollow`. A visitor's follows are kept on the device and move to the account at login. Use it, not `match.isFollowed`, for the Follow control. `follow` answers `isFirstFollow`: ask for notification permission then.

## The scorer: `useRallyQueue({ matchId, court })`

State machine 6. Every tap is saved to the device first and sent second.

| Field | Meaning |
|---|---|
| `status` | `online`, `offline`, `syncing`, `synced`, `conflict`: the indicator |
| `savedCount` | "N rallies saved on this phone" |
| `sentCount` | "Sent N saved rallies", after a sync |
| `score` | The replay of the accepted log plus the queue: show this, not the query's score |
| `canConfirm` | The match is over and the queue is empty: offer "Confirm result" only then |
| `error` | Why sending stopped (`unauthenticated`: ask for the PIN again; `idempotency_mismatch`: an error to report) |
| `setAsideCount`, `isReadOnly` | Conflict: the organiser changed the match, or another device or tab holds the scorer |
| `isDurable` | False in private browsing: warn before scoring |

`tap(event)` (any event of the log without `clientId`, `seq` and `at`: `{ type: 'rally', winner }`, `{ type: 'timeout', side, kind? }`, a setup, end change, penalty, retirement or forfeit), `undo()`, `undoTo(fromClientId)`, `confirm()` and `retry()` answer a `Result`; `describeUndoTo(fromClientId)` gives the confirm text ("Remove 2 rallies: …"), offline too. Only standard time-outs count against a game's allowance; a tap the device could not save is refused and the score does not change. Sending is retried on the browser's `online` event, on focus, when realtime reconnects and every five seconds; with `court` the hook also sends the referee's heartbeat. `takeOver(pin?)` is "Score on this phone instead": it claims the scorer from the other device with `force` and the court's PIN (an organiser sends none) and scores from here; a wrong PIN answers `pin_invalid`. Taps are stamped with the backend's clock (the offset `system.now` gave, kept for offline reloads), never before the last event.

## Photos

`resizeImage(file, purpose, { crop })` (from `@/api/hooks`), then `useApiMutation('media', 'upload')` with `{ purpose, ownerId, ...resized.data }`. Use the answer's `id`: a tournament's `coverPhotoId` and `galleryIds` through `tournaments.update` (in the wizard, the draft's `clientId` is the owner and the ids go in the draft), a squad player's `photoId`, the entry form's `answers.photo`. Show `url`. Refusals are `unsupported_type` and `too_large`, from the resize already.

## Static export

Rendering a hook on the server touches no storage, channel or network: queries and subscriptions start in effects. Dynamic screens still read route params after `useHydrated()` (CLAUDE.md rule 11) and pass `{ enabled: hydrated }`.
