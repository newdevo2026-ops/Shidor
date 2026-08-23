/* הסוכן: מושך את לוח המשחקים לשבועיים הקרובים וכותב data/schedule.js
   מקורות: football-data.org (כדורגל, 12 תחרויות מרכזיות, דורש טוקן חינמי)
            NBA (פיד ציבורי, בלי מפתח)
   רץ ב-GitHub Actions — ראה .github/workflows/update.yml */

import { writeFile, mkdir } from "node:fs/promises";

const TOKEN = process.env.FOOTBALL_DATA_TOKEN || "";
const TZ = "Asia/Jerusalem";
const DAYS_AHEAD = 14;

const dayISO = d => d.toLocaleDateString("sv-SE", { timeZone: TZ });
const addDays = (base, n) => { const d = new Date(base); d.setDate(d.getDate() + n); return d; };
const today = new Date();

/* מזהה תחרות של football-data ← מזהה הליגה המקביל ב-API-Football,
   כדי שהכוכבים ומיפוי השידורים באתר יעבדו על שני המקורות */
const FD2AF = {
  2021: 39,  // Premier League
  2016: 40,  // Championship
  2001: 2,   // Champions League
  2018: 4,   // Euro
  2000: 1,   // World Cup
  2002: 78,  // Bundesliga
  2014: 140, // La Liga
  2019: 135, // Serie A
  2015: 61,  // Ligue 1
  2003: 88,  // Eredivisie
  2017: 94,  // Primeira Liga
  2013: 71,  // Brasileirão
};

const STATUS = {
  SCHEDULED:"NS", TIMED:"NS", IN_PLAY:"LIVE", PAUSED:"HT",
  FINISHED:"FT", SUSPENDED:"PST", POSTPONED:"PST", CANCELLED:"CANC", AWARDED:"AWD"
};

const out = { updated: new Date().toISOString(), football: {}, basketball: {} };
const push = (sport, g) => { (out[sport][dayISO(new Date(g.ts))] ||= []).push(g); };

async function football(){
  if (!TOKEN){ console.log("אין FOOTBALL_DATA_TOKEN — מדלג על כדורגל"); return; }
  const ranges = [[0, 9], [10, DAYS_AHEAD]]; // מקסימום 10 ימים לבקשה
  for (const [a, b] of ranges){
    const url = `https://api.football-data.org/v4/matches?dateFrom=${dayISO(addDays(today, a))}&dateTo=${dayISO(addDays(today, b))}`;
    const res = await fetch(url, { headers: { "X-Auth-Token": TOKEN } });
    if (!res.ok){ console.error("football-data:", res.status, await res.text()); continue; }
    const json = await res.json();
    for (const m of json.matches || []){
      push("football", {
        ts: Date.parse(m.utcDate),
        leagueId: FD2AF[m.competition?.id] ?? ("fd" + m.competition?.id),
        league: m.competition?.name || "",
        country: m.area?.name || "",
        leagueLogo: m.competition?.emblem || "",
        homeId: "fd" + m.homeTeam?.id, home: m.homeTeam?.name || "?", homeLogo: m.homeTeam?.crest || "",
        awayId: "fd" + m.awayTeam?.id, away: m.awayTeam?.name || "?", awayLogo: m.awayTeam?.crest || "",
        homeWin: m.score?.winner === "HOME_TEAM", awayWin: m.score?.winner === "AWAY_TEAM",
        hs: m.score?.fullTime?.home ?? null, as: m.score?.fullTime?.away ?? null,
        short: STATUS[m.status] || "NS", elapsed: null,
        venue: m.venue || ""
      });
    }
    await new Promise(r => setTimeout(r, 6500)); // מגבלת 10 בקשות לדקה
  }
  console.log("כדורגל: הסתיים");
}

async function nba(){
  try{
    const res = await fetch("https://cdn.nba.com/static/json/staticData/scheduleLeagueV2.json");
    if (!res.ok) throw new Error("NBA feed " + res.status);
    const json = await res.json();
    const min = addDays(today, -2).getTime(), max = addDays(today, DAYS_AHEAD).getTime();
    const logo = id => `https://cdn.nba.com/logos/nba/${id}/global/L/logo.svg`;
    for (const gd of json.leagueSchedule?.gameDates || []){
      for (const g of gd.games || []){
        const ts = Date.parse(g.gameDateTimeUTC);
        if (!ts || ts < min || ts > max) continue;
        push("basketball", {
          ts,
          leagueId: 12, league: "NBA", country: "USA", leagueLogo: "",
          homeId: "nba" + g.homeTeam.teamId, home: `${g.homeTeam.teamCity || ""} ${g.homeTeam.teamName || ""}`.trim(), homeLogo: logo(g.homeTeam.teamId),
          awayId: "nba" + g.awayTeam.teamId, away: `${g.awayTeam.teamCity || ""} ${g.awayTeam.teamName || ""}`.trim(), awayLogo: logo(g.awayTeam.teamId),
          homeWin: g.homeTeam.score > g.awayTeam.score, awayWin: g.awayTeam.score > g.homeTeam.score,
          hs: g.gameStatus > 1 ? g.homeTeam.score : null, as: g.gameStatus > 1 ? g.awayTeam.score : null,
          short: g.gameStatus === 3 ? "FT" : "NS", elapsed: null,
          venue: [g.arenaName, g.arenaCity].filter(Boolean).join(", ")
        });
      }
    }
    console.log("NBA: הסתיים");
  } catch(e){ console.error("NBA:", e.message); }
}

await football();
await nba();
for (const s of ["football", "basketball"])
  for (const k in out[s]) out[s][k].sort((a, b) => a.ts - b.ts);

await mkdir("data", { recursive: true });
await writeFile("data/schedule.js", "window.MZ_SCHEDULE = " + JSON.stringify(out) + ";\n");
const n = s => Object.values(out[s]).reduce((t, a) => t + a.length, 0);
console.log(`נכתב data/schedule.js — כדורגל: ${n("football")} משחקים, כדורסל: ${n("basketball")}`);
