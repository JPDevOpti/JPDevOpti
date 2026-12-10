// Renders the contribution calendar of the profile as a styled SVG card.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const LOGIN = process.env.PROFILE_LOGIN ?? "JPDevOpti";
const OUTPUT = process.env.OUTPUT ?? "assets/contributions.svg";
const TOKEN = process.env.GITHUB_TOKEN;

const CELL = 11;
const STEP = 14;
const GRID_X = 58;
const GRID_Y = 92;
const PADDING = 24;

const LEVELS = {
  NONE: "#161b22",
  FIRST_QUARTILE: "#0c4a6e",
  SECOND_QUARTILE: "#0369a1",
  THIRD_QUARTILE: "#0ea5e9",
  FOURTH_QUARTILE: "#7dd3fc",
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif";

const QUERY = `query ($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount contributionLevel weekday } }
      }
    }
  }
}`;

async function fetchCalendar() {
  if (!TOKEN) throw new Error("GITHUB_TOKEN is required");
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: QUERY, variables: { login: LOGIN } }),
  });
  const body = await response.json();
  if (!response.ok || body.errors) {
    throw new Error(`GitHub API error: ${JSON.stringify(body.errors ?? body)}`);
  }
  return body.data.user.contributionsCollection.contributionCalendar;
}

function summarize(weeks) {
  const days = weeks.flatMap((week) => week.contributionDays);
  const counts = days.map((day) => day.contributionCount);
  return {
    activeDays: counts.filter((count) => count > 0).length,
    bestDay: Math.max(...counts),
  };
}

function monthLabels(weeks) {
  const labels = [];
  let previousMonth = -1;
  weeks.forEach((week, column) => {
    const month = Number(week.contributionDays[0].date.slice(5, 7)) - 1;
    if (month === previousMonth || column > weeks.length - 3) return;
    previousMonth = month;
    const last = labels.at(-1);
    if (last && column - last.column < 3) labels.pop();
    labels.push({ column, text: MONTHS[month] });
  });
  return labels;
}

function render({ totalContributions, weeks }) {
  const { activeDays, bestDay } = summarize(weeks);
  const gridWidth = weeks.length * STEP - (STEP - CELL);
  const width = GRID_X + gridWidth + PADDING;
  const legendY = GRID_Y + 7 * STEP + 14;
  const height = legendY + CELL + PADDING - 4;
  const format = (value) => value.toLocaleString("en-US");

  const columns = weeks
    .map((week, column) => {
      const cells = week.contributionDays
        .map(
          (day) =>
            `<rect y="${day.weekday * STEP}" width="${CELL}" height="${CELL}" rx="3" fill="${LEVELS[day.contributionLevel]}"/>`,
        )
        .join("");
      return `<g class="week" transform="translate(${column * STEP} 0)" style="animation-delay:${column * 14}ms">${cells}</g>`;
    })
    .join("");

  const months = monthLabels(weeks)
    .map(({ column, text }) => `<text x="${GRID_X + column * STEP}" y="${GRID_Y - 10}">${text}</text>`)
    .join("");

  const weekdays = [
    [1, "Mon"],
    [3, "Wed"],
    [5, "Fri"],
  ]
    .map(([row, text]) => `<text x="${PADDING}" y="${GRID_Y + row * STEP + 9}">${text}</text>`)
    .join("");

  const legendColors = Object.values(LEVELS);
  const legendX = width - PADDING - 36 - legendColors.length * STEP;
  const legend = legendColors
    .map(
      (color, index) =>
        `<rect x="${legendX + index * STEP}" y="${legendY}" width="${CELL}" height="${CELL}" rx="3" fill="${color}"/>`,
    )
    .join("");

  const label = `${format(totalContributions)} contributions in the last year`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${label}">
<style>
text{font-family:${FONT};font-size:11px;fill:#8b949e}
.total{font-size:26px;font-weight:700;fill:#ffffff}
.caption{font-size:14px;fill:#c9d1d9}
.stat{font-size:12px}
.stat tspan{fill:#38bdf8;font-weight:600}
.week{animation:reveal .5s ease-out both}
@keyframes reveal{from{opacity:0;transform:translateY(6px)}}
@media (prefers-reduced-motion:reduce){.week{animation:none}}
</style>
<defs>
<linearGradient id="accent" x1="0" x2="1"><stop offset="0" stop-color="#38bdf8"/><stop offset="1" stop-color="#38bdf8" stop-opacity="0"/></linearGradient>
</defs>
<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="#0d1117" stroke="#21262d"/>
<rect x="${PADDING}" y="56" width="120" height="2" rx="1" fill="url(#accent)"/>
<text x="${PADDING}" y="44"><tspan class="total">${format(totalContributions)}</tspan><tspan class="caption" dx="8">contributions in the last year</tspan></text>
<text class="stat" x="${width - PADDING}" y="42" text-anchor="end"><tspan>${format(activeDays)}</tspan> active days  ·  best day <tspan>${format(bestDay)}</tspan></text>
${months}
${weekdays}
<g transform="translate(${GRID_X} ${GRID_Y})">${columns}</g>
<text x="${legendX - 8}" y="${legendY + 9}" text-anchor="end">Less</text>
${legend}
<text x="${width - PADDING}" y="${legendY + 9}" text-anchor="end">More</text>
</svg>
`;
}

const calendar = await fetchCalendar();
await mkdir(dirname(OUTPUT), { recursive: true });
await writeFile(OUTPUT, render(calendar));
console.log(`${OUTPUT}: ${calendar.totalContributions} contributions`);
