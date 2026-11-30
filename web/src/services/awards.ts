import { ClassicStanding, H2HScheduleRow, MonthlyAward, WeeklyWinner } from '../types';
import { INITIAL_PLAYERS } from '../data/initialData';
import { MonthRange } from './liveStandings';
import { WINNER_SEPARATOR } from './prizes';

/**
 * Who wins each week and each month, worked out from the live-merged standings.
 *
 * Every tab (Tổng quan, Nhất tuần, Nhất tháng, Quỹ thưởng) reads its winners from here, so they always agree and
 * always show the latest scores, including a round or month still in progress. The sheet's award rows are a
 * snapshot from the last rebuild and lag behind a running round; they are only used where the scores needed to
 * work a winner out are not loaded yet.
 */

/** Classic month ranking: total points of the month's gameweeks. */
export function classicMonthRankings(month: MonthRange, classicStandings: ClassicStanding[]) {
  return classicStandings.map(p => {
    let monthTotal = 0;
    let playedCount = 0;
    const gwBreakdown: { gw: number; score: number | null }[] = [];

    month.gws.forEach(gw => {
      const score = p.scores[gw - 1];
      gwBreakdown.push({ gw, score });
      if (score !== null) {
        monthTotal += score;
        playedCount++;
      }
    });

    const average = playedCount > 0 ? (monthTotal / playedCount).toFixed(1) : '0.0';

    return {
      id: p.id,
      manager: p.manager,
      team: p.team,
      avatarUrl: p.avatarUrl,
      clubLogoUrl: p.clubLogoUrl,
      favoriteClub: p.favoriteClub,
      fanClubNickname: p.fanClubNickname,
      clubColors: p.clubColors,
      monthTotal,
      playedCount,
      average,
      gwBreakdown,
      overallTotal: p.total,
    };
  }).sort((a, b) => b.monthTotal - a.monthTotal);
}

/**
 * H2H month ranking from the league's real draw. RULE: H2H points → GD → GF → Classic month total. This is
 * intentionally different from the overall H2H League table (H2H points → Classic total).
 */
export function h2hMonthRankings(
  month: MonthRange,
  classicStandings: ClassicStanding[],
  schedule: H2HScheduleRow[] | null,
  classicRows = classicMonthRankings(month, classicStandings),
) {
  return INITIAL_PLAYERS.map(p => {
    const classicRecord = classicStandings.find(c => c.id === p.id);
    let won = 0;
    let drawn = 0;
    let lost = 0;
    let gf = 0; // Points for (Total FPL score in month)
    let ga = 0; // Points against (Opponents' FPL score in month)
    let pCount = 0;

    const gwResults: {
      gw: number;
      result: 'W' | 'D' | 'L' | '-';
      myScore: number | null;
      oppScore: number | null;
      oppManager: string;
      isHome: boolean;
    }[] = [];

    month.gws.forEach(gw => {
      const fixture = (schedule || []).find(m => m.gw === gw && (m.homeId === p.id || m.awayId === p.id));
      const isHome = fixture ? fixture.homeId === p.id : true;
      const opp = fixture ? { id: isHome ? fixture.awayId : fixture.homeId } : null;
      const oppStanding = opp ? classicStandings.find(c => c.id === opp.id) : null;

      const myScore = classicRecord ? classicRecord.scores[gw - 1] : null;
      const oppScore = oppStanding ? oppStanding.scores[gw - 1] : null;

      if (myScore !== null && oppScore !== null) {
        pCount++;
        gf += myScore;
        ga += oppScore;
        const oppManager = INITIAL_PLAYERS.find(ip => ip.id === opp?.id)?.manager || '';
        if (myScore > oppScore) {
          won++;
          gwResults.push({ gw, result: 'W', myScore, oppScore, oppManager, isHome });
        } else if (myScore === oppScore) {
          drawn++;
          gwResults.push({ gw, result: 'D', myScore, oppScore, oppManager, isHome });
        } else {
          lost++;
          gwResults.push({ gw, result: 'L', myScore, oppScore, oppManager, isHome });
        }
      } else {
        gwResults.push({
          gw,
          result: '-',
          myScore: null,
          oppScore: null,
          oppManager: INITIAL_PLAYERS.find(ip => ip.id === opp?.id)?.manager || '',
          isHome,
        });
      }
    });

    const gd = gf - ga;
    const h2hPts = won * 3 + drawn * 1;
    const monthClassicTotal = classicRows.find(c => c.id === p.id)?.monthTotal || 0;

    return {
      id: p.id,
      manager: p.manager,
      team: p.team,
      avatarUrl: p.avatarUrl,
      clubLogoUrl: p.clubLogoUrl,
      favoriteClub: p.favoriteClub,
      fanClubNickname: p.fanClubNickname,
      clubColors: p.clubColors,
      pCount,
      won,
      drawn,
      lost,
      gf,
      ga,
      gd,
      h2hPts,
      monthClassicTotal,
      gwResults,
    };
  }).sort((a, b) => {
    if (b.h2hPts !== a.h2hPts) return b.h2hPts - a.h2hPts;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return b.monthClassicTotal - a.monthClassicTotal;
  });
}

/** Both month rankings and their winners; equal on every tie-break shares the prize. */
export function monthResults(month: MonthRange, classicStandings: ClassicStanding[], schedule: H2HScheduleRow[] | null) {
  const classicMonthlyRankings = classicMonthRankings(month, classicStandings);
  const h2hMonthlyRankings = h2hMonthRankings(month, classicStandings, schedule, classicMonthlyRankings);

  const topClassicScore = classicMonthlyRankings[0]?.monthTotal || 0;
  const isClassicPlayed = classicMonthlyRankings[0]?.playedCount > 0;
  const tiedClassicWinners = isClassicPlayed && topClassicScore > 0
    ? classicMonthlyRankings.filter(p => p.monthTotal === topClassicScore)
    : [classicMonthlyRankings[0]];
  const isClassicTie = tiedClassicWinners.length > 1;
  const classicPrizeEach = isClassicTie ? Math.floor(100000 / tiedClassicWinners.length) : 100000;

  const topH2HPts = h2hMonthlyRankings[0]?.h2hPts || 0;
  const topH2HGD = h2hMonthlyRankings[0]?.gd || 0;
  const topH2HGF = h2hMonthlyRankings[0]?.gf || 0;
  const topH2HClassic = h2hMonthlyRankings[0]?.monthClassicTotal || 0;
  const isH2HPlayed = h2hMonthlyRankings[0]?.pCount > 0;
  // Joint winners only if H2H points AND GD AND GF AND Classic points are all completely equal
  const tiedH2HWinners = isH2HPlayed && topH2HPts > 0
    ? h2hMonthlyRankings.filter(p => p.h2hPts === topH2HPts && p.gd === topH2HGD && p.gf === topH2HGF && p.monthClassicTotal === topH2HClassic)
    : [h2hMonthlyRankings[0]];
  const isH2HTie = tiedH2HWinners.length > 1;
  const h2hPrizeEach = isH2HTie ? Math.floor(100000 / tiedH2HWinners.length) : 100000;

  return {
    classicMonthlyRankings,
    h2hMonthlyRankings,
    topClassicScore,
    isClassicPlayed,
    tiedClassicWinners,
    isClassicTie,
    classicPrizeEach,
    topH2HPts,
    topH2HGD,
    topH2HGF,
    topH2HClassic,
    isH2HPlayed,
    tiedH2HWinners,
    isH2HTie,
    h2hPrizeEach,
  };
}

export type MonthAwardView = MonthlyAward & { provisional: boolean };
export type WeeklyAwardView = WeeklyWinner & { provisional: boolean };

/**
 * A month's award as every tab shows it: the winners of the live ranking (the Nhất tháng tab's own numbers),
 * the sheet row only for what cannot be worked out yet (no scores loaded, or no H2H draw loaded). `provisional`
 * is true while the month still has a gameweek FPL has not finished.
 */
export function monthAwardView(
  award: MonthlyAward,
  months: MonthRange[],
  classicStandings: ClassicStanding[],
  schedule: H2HScheduleRow[] | null,
  finishedGws: number,
): MonthAwardView {
  const month = months.find(m => m.name === award.monthName);
  if (!month || !month.gws.length) return { ...award, provisional: false };
  const r = monthResults(month, classicStandings, schedule);
  const view: MonthAwardView = { ...award, provisional: Math.max(...month.gws) > finishedGws };
  if (r.isClassicPlayed) {
    view.classicWinner = r.topClassicScore > 0 ? r.tiedClassicWinners.map(p => p.manager).join(WINNER_SEPARATOR) : '';
    view.classicPoints = r.topClassicScore > 0 ? r.topClassicScore : 0;
  }
  if (schedule && r.isH2HPlayed) {
    view.h2hWinner = r.topH2HPts > 0 ? r.tiedH2HWinners.map(p => p.manager).join(WINNER_SEPARATOR) : '';
    view.h2hPoints = r.topH2HPts > 0 ? r.topH2HPts : 0;
  }
  return view;
}

/**
 * A gameweek's winner as every tab shows it: the top score of the live-merged standings for that gameweek
 * (joint leaders joined as "A & B", like the sheet), the sheet row when no score is loaded for it.
 */
export function weeklyAwardView(
  week: WeeklyWinner,
  classicStandings: ClassicStanding[],
  finishedGws: number,
): WeeklyAwardView {
  const played = classicStandings
    .map(p => ({ manager: p.manager, points: p.scores[week.gw - 1] }))
    .filter((p): p is { manager: string; points: number } => p.points !== null && p.points !== undefined);
  const provisional = week.gw > finishedGws;
  if (!played.length) return { ...week, provisional };
  const top = Math.max(...played.map(p => p.points));
  return {
    ...week,
    winner: played.filter(p => p.points === top).map(p => p.manager).join(WINNER_SEPARATOR),
    points: top,
    provisional,
  };
}
