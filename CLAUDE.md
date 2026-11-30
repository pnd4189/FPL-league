# CLAUDE.md — HTCV FPL League 2026-2027

## Project Overview

Google Apps Script (backend) + React/Vite/Tailwind (frontend) dashboard for the HTCV internal Fantasy Premier League — Season 2026-2027.

**Google Sheet ID:** `1QgE5GaFRSf9Qhv7KuD5UOccoMsxmM_98muPurRB2UHE`
**Apps Script Project ID:** `1PWY1iR5xdzuQYMCDnX62a7__I03nuBWuLL5feES6cpEb_V31kGp9JA8R`
**Web App API:** `https://script.google.com/macros/s/AKfycbwwMl1mxX-q7CJHNgpB5xAUYHdwfjg8zBrgqDhNKsVc84nIi9uKzmIIkoyfgpPHigmWSg/exec`

## Structure

```
apps-script/        # 15 modular .gs files + manifest
  Config.gs          Season config, 14 managers, month→GW map, safe logging
  FPLApi.gs          FPL API fetch helpers + cached season state
  Live.gs            In-play (provisional) gameweek scoring
  LiveStandings.gs   Live gameweek folded into the settled Classic/H2H sheet tables (pure logic; the chat's copy of web/src/services/liveStandings.ts)
  AutoSubs.gs        FPL auto-sub + vice-captain rules (pure logic, replayable)
  AdvisorLogic.gs    Round-assistant scoring rules (pure logic, replayable)
  Advisor.gs         Round-assistant data: player/fixture pool, squads, endpoints
  Ai.gs              AI client: Mercury 3 (Inception, primary, reasoning medium) → Dahl Inference fallback, <think> stripping
  AiFacts.gs         Question routing (keywords → topics) + fact packs (captain, H2H, transfers, health, chips, league, players)
  Lucky.gs           Lucky-number fact pack for Shark Lâm and Đại: real XSMB statistics (last 30 days) for EVERY number the question names, plus the H2H score digits (current round from the live payload, earlier rounds from the schedule; a round still at 0–0 is skipped) and the hottest numbers
  PlanLogic.gs       Chip timing, free-transfer estimate, transfer plan (hit rule), AI answer checking (pure logic)
  AiAdvisor.gs       AI comment per manager (written on demand when the numbers change) + league chat, memory, 30-day log
  DataProcessor.gs   Parse & write settled data to Google Sheet (26 tabs)
  Triggers.gs        Auto-refresh 6h + hourly settlement check + daily 23:00 refresh (FPL corrects figures late on the day a round ends)
  Menu.gs            Custom Sheet menu
  WebApp.gs          REST API doGet/doPost endpoints
  appsscript.json    Manifest

web/                # React 19 + TypeScript + Vite 6 + Tailwind CSS
  src/components/    16 TSX components
  src/data/          initialData.ts (14 HLV, clubs, prizes)
  src/services/      fplApi.ts (API client), liveStandings.ts (live merge)
  src/types/         TypeScript interfaces
  public/assets/     Banner image
```

## Development Rules

- **Backend:** 15 separate .gs modules. Do NOT merge into one file.
- **Frontend:** React + TypeScript. No external UI libraries beyond lucide-react icons.
- **Data sync:** settled data via 6h trigger + hourly settlement check + manual button. Page open does NOT run a full refresh — it polls `?action=live` instead.
- **Live scoring:** standings must move during a gameweek. Live points come from `event/{gw}/live/` + cached squad picks; the website merges them onto the settled tables (`web/src/services/liveStandings.ts`). Never write live data to the Sheet.
- **Auto-substitutions:** FPL only rewrites `entry/{id}/event/{gw}/picks/` into the effective (subs applied, captain→vice) lineup 1-2h after the GW's last match. The moment every fixture is `finished_provisional`, `applyAutoSubs_()` (AutoSubs.gs) applies the same rules locally — bench order 1-2-3, ≥3 DEF and ≥1 FWD, GK only for GK, a card from the bench counts as played, captain→vice, no subs under Bench Boost — and `?action=live` flags `autoSubsProvisional`. Picks keep being refetched (5-min throttle) until FPL publishes (`subsDone`: any sub in the league, or the event is finished); from then on FPL's lineup is used as-is. Player points come straight from `event/{gw}/live/` — bonus is already included in-match this season, never estimate it from BPS. Replayed against GW1-8: 112/112 manager-GWs match FPL's points and sub order.
- **H2H GA:** the standings api never returns `points_against` — derive GA from the stored match rows. The display GW's matches are always refetched (points go provisional→final); older settled GWs reuse stored rows. Every "⚔️ H2H BXH" column (P/W/D/L/GF/GA/GD/Pts) must come from the SAME settled-GW row set (`finished && dataChecked`) — summing provisional display-GW rows while GF/Pts count finished GWs only produced garbage GD (fixed 2026-08-31).
- **H2H Classic Total:** column K mirrors the Classic tab's TOTAL — the manager's net-points sum over every FantasyData row (live GW included), same as `updateClassicStandings()`. It is NOT the H2H match-point sum: that only covers settled GWs, so the two tabs would drift apart as the season runs (fixed 2026-08-31).
- **Current-round H2H score:** every place that shows or quotes the score of the round being played (H2H tab, Phân tích tab, lucky-number card in the tab and in the chat popup, chat facts) must read the `?action=live` `h2h` rows — `currentRoundH2H` (web, `liveStandings.ts`) / `currentH2HScore_` (backend, `AiFacts.gs`; it reads `getLiveDataFresh_()`, so the chat never works from a copy older than a minute, like a page that has just opened). Nothing about the score is stored or hard-coded: the lucky pair is `score % 100` of whatever the latest live load says. `?action=h2h_schedule` takes its points from FPL's league endpoint, which lags a running round by hours (GW10: schedule 21–38 vs live 58–69 for the same match), so it only serves finished rounds or stands in when the live payload is unavailable. Wait for the first live load (`liveReady`) before falling back, or the lagging score flashes up. Stored AI comments never quote the live score (they would go stale); the chat does, and calls the coming round "vòng sắp tới … dự kiến". The chat's Classic/H2H ranks come from `mergeLiveTables_` (LiveStandings.gs), which repeats the website's merge on the sheet rows — the H2H ranking is done AFTER the Classic column is mirrored, on both sides — so "hạng 12, 561 điểm" in the chat is what the tab shows. Until the first live load finishes the H2H tab shows a loading line for the current round instead of the schedule's old points (`liveReady`).
- **Weekly and monthly winners (owner's rule 2026-11-30: always the latest scores, never wait for a round to end):** every tab — Tổng quan, Nhất tuần, Nhất tháng, Quỹ thưởng — takes its winners from `web/src/services/awards.ts` (`weeklyAwardView`, `monthAwardView`, `monthResults`), worked out from the live-merged standings, a running round or month included and labelled "tạm tính" until FPL finishes it. The sheet's `Weekly Winners` / `Monthly Awards` rows are a snapshot of the last rebuild (they showed Shark Tú/Khánh for November while the live ranking said Cường/Cường) and only fill in what cannot be computed yet (no scores, H2H draw not loaded) plus the payment ticks. Replayed on real data: GW1-11 and Aug-Oct identical to the sheet.
- **Ranking tables on phones:** a wide `<table>` with sticky name columns pushes the numbers that matter (H2H Pts, month total) off the right edge of a 390px screen and forced a scroll box inside the page. Every ranking therefore has two views: the table for `md` and up (`hidden md:block`) and a `RankCardList` of `RankCard`s for phones (`web/src/components/RankCards.tsx`) — rank, name and the one key number side by side, small stats as wrapping chips, extra detail on tap. A new ranking table needs both.
- **H2H ranking — two distinct rules:** overall H2H League table ranks by official FPL rule (H2H Pts → Classic Total). Monthly H2H (Nhất tháng) ranks by H2H Pts → GD → GF → month classic total. Never copy one rule onto the other tab.
- **Month→GW map:** derived from real FPL deadlines at runtime (`getMonthGwMap()`). Do NOT hardcode; the 2026-27 calendar is Aug GW1-2, Sep GW3-5, Oct GW6-9, Nov GW10-12, Dec GW13-18, Jan GW19-23, Feb GW24-27, Mar GW28-30, Apr GW31-33, May GW34-38.
- **Sheet columns owned by humans** (`Đã trả?`, `Ngày`, `Đã trả Classic/H2H?`) must be read back and preserved on every refresh.
- **Simple triggers (onEdit):** Must use `getActiveSpreadsheet()`, NOT `openById()`.
- **Language:** UI text in Vietnamese. Code/comments in English.
- **Styling:** Tailwind CSS. EPL purple `#37003C` + neon green `#00ff87` + cyan `#04f5ff` theme.

## Key Data

- 14 managers (IDs: 57214, 71922, 152158, 186794, 695284, 701064, 786718, 832249, 1189156, 1860254, 3053458, 4334607, 4403856, 5934296)
- Classic League: 132688, H2H League: 132702
- Prize pool: 7,000,000 VND (14 × 500k fee)
- Prize structure: Weekly 50k×38, Monthly Classic 100k×10, Monthly H2H 100k×10, Season Classic top3 800k/500k/200k, Season H2H top3 800k/500k/200k, Cup 100k

## API Endpoints

- `?action=dashboard` — Summary stats & last updated
- `?action=classic` — Classic BXH matrix (14 rows × 38 GWs)
- `?action=h2h` — H2H standings (14 rows)
- `?action=weekly` — Weekly winner records (38 rows)
- `?action=monthly` — Monthly awards (10 rows)
- `?action=live` — Provisional in-play scores + H2H (90s cache, polled by the website). `&fresh=1` (page open, tab back in front, after a sync) rebuilds when the shared copy is older than 60s, so a crowd opening the site costs at most one rebuild a minute
- `?action=h2h_schedule` — Real league fixtures for all 38 GWs from the FPL api (pairings + played points), 5-min cache
- `?action=advisor&id=ENTRY_ID` — Round assistant for one manager (captain top 3, H2H edge/threat vs the coming opponent, transfer ideas, squad health), 10-min cache; read-only. Expected points are OUR model, never FPL's `ep_next` (this season `ep_next` == `form` == last-3-GW points / 3 for 89% of players and ignores the opponent): per-position least squares on ppg, form, xGI/90, minutes share, FDR, venue, price (`ADVISOR_XP_COEF` in AdvisorLogic.gs; refit with `tools/advisor-model/`). Captains = MID/FWD starters by next-GW xP; transfers/hunt rank by 5-GW xP; squads = latest GW picks + saved transfers for the coming GW
- `?action=chat&id=ENTRY_ID&q=QUESTION[&fresh=1]` — League chat (GET only: Apps Script answers no CORS preflight). Needs Script Properties `INCEPTION_API_KEY` (Mercury 3, primary) and/or `DAHL_API_KEY` (fallback); both are user-set, never in code or chat. There is no passcode any more: anyone with the page can ask. The Lucky Numbers card (Shark Lâm, Đại only) has a question box that sends to this chat; topic `lucky` (xsmb, may mắn, số đẹp, lô, soi cầu, cặp số…) gives the XSMB pack, and for those two users a number named like lottery talk ("số 44", "con 07", "cặp 12-21"; not when a player is named, that is a shirt number) adds it too. The pack carries the real count, rank and last appearance of each named number (up to 6), so the model never refuses "I have no data" for a number that is not the H2H pair; with no number named the suggested pair is always the two digits of the current H2H score (`CẶP SỐ MẶC ĐỊNH`), the hottest numbers are only extra; "cặp" must not read as "cap" (captain). ONE pool of 200 questions/day for the whole league (Vietnam time, Script Property `chat|DAY|all`, never shown on the web, refunded when the AI fails; past 200 the chat answers "đã hết lượt, chờ ngày mai"), 300-char questions. Keywords route the question (`routeQuestion_`, chip names matched first; English terms of 5+ letters forgive one typo, two for 8+, a letter swap counts as one — "nên wilcard vòng nào" once fell through and got "no chip data"; single accented syllables like bán/mua/giữ never matched without accents; a question with no topic gets the default packs plus a one-line chip summary) to small fact packs (`buildAiFacts_`) — never dump everything: a 3,000-token prompt took 30-43s on MiniMax, ~500 tokens ~6s, and one Apps Script fetch dies at 60s. Every conclusion is computed in code (H2H verdict, chip state/timing incl. a TRẢ LỜI TRỰC TIẾP line for a named chip, a Wildcard verdict from suggested swaps vs free transfers, free-transfer estimate) because MiniMax read 40.8 vs 42.7 backwards and said a used Triple Captain was still available. `checkAnswer_` rejects answers naming players or numbers not in the facts → one rewrite (only if the first call took <18s) → else the raw facts are returned (`source: facts`). Last 2 turns kept 30 min in CacheService (`fresh=1` resets); a follow-up naming a player gets only that player's facts. Each answered question is logged anonymously (no manager id, no answer) to the `AI_Chat_Log` sheet, pruned hourly to 30 days / 3,000 rows. Web waits 90s (backend worst case ~80s). Real-AI check 2026-10-30: 14/14 eval answers factually right, median ~6s
- **Free transfers and the transfer plan (chat + AI comment):** the public API has no free-transfer field (`my-team` needs a login → 403), so `estimateFreeTransfers_` rebuilds it from `entry/{id}/history/`: +1 per GW after the opening squad, cap 5, transfers beyond the free ones cost 4, and a Wildcard/Free Hit week FREEZES the bank (nothing spent, no +1). That rule matches the real hits of all 14 managers in 98/98 GW2-8 weeks; adding +1 after a chip week (what the official text suggests) matched only 94/98. Chips of PAST gameweeks are in the history; the chip of the coming GW is not (its picks return 404 until the deadline), so saved moves beyond the free ones are stated as conditional ("you made N transfers in the FPL app for this GW but have F free ones, so N−F cost 4 each unless a Wildcard/Free Hit is played", "the chip of this week is not published yet") — wording like "saved" confused the owner, "made in the FPL app, deadline not passed" is what it means — never guessed; beyond free+2 no further swaps are suggested. Selling price = buy + floor((now − buy)/2) when the price rose (official rule: half the rise, rounded down), buy price from `entry/{id}/transfers/` (`element_in_cost`) or `now_cost − cost_change_start` for the opening squad; the API's `value` is the MARKET value of the squad + bank, so selling prices cannot be checked against it. Suggestions keep at most 3 players per club. `planTransfers_` weighs ≤5 swaps within the shared budget; a swap's gain = buyer − seller (a bench seller: buyer − the weakest starter of that position). The thresholds are backtested (`tools/advisor-model/calibrate_transfers.py`, 3 seasons, 1,908 simulated swaps): the model's predicted gain is ~2× the real one (slope 0.51) and swapping a player who still plays realizes ~4.7 points per 5 GWs whatever the predicted gain between 6 and 14 — about the price of one -4 hit — so hits are recommended only when the seller is a starter with ≤1 predicted point and the buyer has ≥12 (real 15-20 points, above 4 in 92%), and never more than ONE -4 per week (league owner's rule, 2026-10-30, `MAX_HITS`); free transfers are used for gains ≥2 (rule of thumb); at 5 banked, unused ones are lost. The plan is attached to chip (Wildcard / Free Hit / generic), H2H, injury, transfer and no-topic questions, not to captain, league, Bench Boost or Triple Captain ones. `AI_REVIEW_VERSION` is part of the review fingerprint so comments written from older facts are rewritten once. **Tone** (`AI_TONE` in AiAdvisor.gs): friendly, light jokes, Vietnamese FPL terms (con hàng, nổ, tịt ngòi, âm điểm, leo rank, ae), learned from PUBLIC sources only (vnfantasy.net articles, voz.vn thread) — Facebook groups and the site's Facebook comments need a login and were not read. No example sentences in the prompt (the model copied them word for word), all-male league so "anh"/"anh em" are fine (owner's call, 2026-11-06), markdown stripped in code (`plainText_`). A small model still adds the odd remark that is not in the data; `checkAnswer_` only catches names and numbers. Stray names/numbers of rejected answers go to the last column of `AI_Chat_Log`. A further model is tried only within 25s of the question arriving (`AI_LATE_START_MS`); Dahl's free tier is sometimes very slow (20-100s).
- `?action=advisor` also returns `aiReview` = `{text, at, fresh}` or null — the STORED comment only, never calls the AI (stays instant). `fresh` = written for today's numbers. `?action=ai_review&id=` (not cacheable) returns `{state, review}`: `fresh` when the stored fingerprint matches, otherwise it writes a new comment (one AI call, up to ~80s, so the web asks for it after the advice is on screen, 90s timeout, polls every 8s on `pending`). Fingerprint (`reviewFingerprint_`) = captain ids, H2H opponent + lead word (hơn/kém/ngang), suggested swap ids, injury list, saved transfers, bank — NOT the expected points, which drift 0.1-0.3 whenever FPL refreshes minutes/form and would rewrite the comment on every visit. Guards without the script lock (it would block refreshes and the chat counters): a cache `busy` marker per manager+fingerprint (100s → `pending`), a 30-min `fail` marker after an AI error or a comment that strays from the facts (old text kept, labelled stale), 120 writes/day cap. Reviews live in Script Properties `ai_review|GW|ID` with `fp`; those without `fp` count as stale. There is no hourly batch any more
- `?action=advisor_hunt&pos=1-4&max=PRICE` — Best available players of a position under a price cap
- `?action=season` — Current/display GW, live flag, month→GW buckets
- `?action=status` — Last refresh state and trigger status
- `?action=refresh&key=htcv-fpl-2027` — Force full refresh (3-min cooldown, script-locked)

Read responses are cached 5 min under a generation token; `refreshFPLAll()` bumps the token to invalidate everything at once.

## Current Status (2026-08-16)

### ✅ Completed
- Apps Script backend deployed and syncing with FPL API
- Google Sheet formatted (26 tabs, EPL purple theme, alternating rows)
- Frontend built: 7 tabs, hero banner, 3D soccer cursor, stadium background
- Auto-sync on page open implemented
- Live round ranking in Nhất Tuần tab
- Provisional monthly standings in Nhất Tháng tab
- Manager prize earnings leaderboard in Giải Thưởng tab
- Fan club branding and real avatar photos for all 14 managers (Shark Tú, Shark Lâm, Hải, Tân, etc.)
- Frontend live at https://htcv-fpl.vercel.app (Vercel project `htcv-fpl`, already linked via `web/.vercel`)
- Captain pick + captain points columns in Nhất Tuần (live GW only, from `?action=live`)
- Squad popup on current-GW points in every tab that shows them (Nhất Tuần, Classic League ⚡GW column, H2H live match cards, Nhất Tháng per-GW cells) — fplgames-style, `web/src/components/SquadTooltip.tsx` + `SquadPopupWrap`. Desktop: cursor tooltip on hover. Touch: tap the points for a bottom sheet (backdrop/✕/Esc/re-tap close)
- Classic tab renamed "Classic League", with a live current-GW column right before TOTAL
- H2H fixtures everywhere come from the real league draw (`?action=h2h_schedule`) — never a locally generated schedule; unplayed GWs show "-" points
- Manager modal links to the official squad: `fantasy.premierleague.com/en/entry/{id}/event/{gw}`
- Hall of Fame tab: past champions with their FPL season total (`web/src/components/HallOfFame.tsx`, totals recorded from `entry/{id}/history/`)
- "Trợ Lý Vòng Đấu" tab (`web/src/components/AdvisorView.tsx`): no AI, no API cost — pure rules over FPL data. AI comment + chat sit on top of it and are optional: Dahl free tier (100M tokens once) can run out (HTTP 402) or hit `model_concurrency` 429 — only MiniMax-M2.7 is verified to answer, GLM/DeepSeek are tried as fallbacks
- Early auto-substitutions at the GW's final whistle (see Development Rules); squad popup marks subs ▲ in / ▼ out

### 🔲 Remaining
- End-of-season: Cup bracket activation after GW35

## Commands

```bash
# Dev server
cd web && npm run dev

# Production build
cd web && npm run build

# Deploy frontend (vercel CLI is not installed globally — run it through npx)
cd web && npx vercel@latest --prod

# Push Apps Script changes (gws CLI is authenticated with script.projects scope)
SID=1PWY1iR5xdzuQYMCDnX62a7__I03nuBWuLL5feES6cpEb_V31kGp9JA8R
DID=AKfycbwwMl1mxX-q7CJHNgpB5xAUYHdwfjg8zBrgqDhNKsVc84nIi9uKzmIIkoyfgpPHigmWSg
gws script +push --script "$SID" --dir apps-script
# Pushing alone does not change the live web app (deployed by phamngocdungdatc since 2026-11-30; old pndhtcv deployment retired) — cut a version and repoint
# the deployment, then allow ~1 min for Google to propagate it.
gws script projects versions create --params "{\"scriptId\":\"$SID\"}" --json '{"description":"..."}'
gws script projects deployments update --params "{\"scriptId\":\"$SID\",\"deploymentId\":\"$DID\"}" \
  --json '{"deploymentConfig":{"scriptId":"'"$SID"'","versionNumber":N,"manifestFileName":"appsscript","description":"HTCV FPL 2026-2027 Web App API"}}'
```
