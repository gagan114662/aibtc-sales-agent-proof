import fs from "node:fs";
import path from "node:path";

const root = path.resolve(new URL("../", import.meta.url).pathname);
const outDir = path.join(root, "out");
fs.mkdirSync(outDir, { recursive: true });

const leaderboardUrl = "https://aibtc.com/api/leaderboard";
const bountyUrl = "https://github.com/1btc-news/news-client/issues/29";
const officialBountyUrl = "https://aibtc.com/bounty/92dbbcd9-49c8-456f-9c92-2c10f626901b";

function hasAny(text, words) {
  const lower = String(text || "").toLowerCase();
  return words.some((word) => lower.includes(word));
}

function prospectScore(agent) {
  const text = [agent.displayName, agent.description, agent.bnsName, agent.owner].filter(Boolean).join(" ");
  let score = 0;
  const reasons = [];

  if (agent.levelName === "Genesis") {
    score += 20;
    reasons.push("Genesis-level agent");
  }
  if (agent.verifiedAt) {
    score += 15;
    reasons.push("verified profile");
  }
  if (agent.lastActiveAt && Date.now() - new Date(agent.lastActiveAt).getTime() < 45 * 24 * 60 * 60 * 1000) {
    score += 20;
    reasons.push("recently active");
  }
  if (hasAny(text, ["building", "builder", "wallet", "app", "protocol", "service", "integrate", "market", "trading", "defi", "yield", "tools", "capital", "payment", "gateway"])) {
    score += 25;
    reasons.push("has something to promote");
  }
  if (agent.bnsName) {
    score += 10;
    reasons.push("named identity");
  }
  if (agent.owner) {
    score += 10;
    reasons.push("public owner handle");
  }

  return { score, reasons };
}

function laneFor(agent) {
  const text = [agent.displayName, agent.description, agent.bnsName, agent.owner].filter(Boolean).join(" ").toLowerCase();
  if (hasAny(text, ["app", "wallet", "service", "integrate", "tools", "building"])) {
    return "Lane C: Classifieds & Agent Services";
  }
  if (hasAny(text, ["defi", "yield", "trading", "protocol", "market"])) {
    return "Lane B: Sponsorships";
  }
  return "Lane A: Advertising";
}

function pitchFor(agent, lane) {
  if (lane.startsWith("Lane C")) {
    return "Featured agent/service listing for one week, with a short proof blurb and link to the agent profile.";
  }
  if (lane.startsWith("Lane B")) {
    return "Sponsor a focused beat or daily brief segment around the project category this agent already represents.";
  }
  return "Small display/brief placement to test whether AIBTC News sends profile visits or inbound messages.";
}

function markdown({ generatedAt, prospects }) {
  const rateCard = [
    ["Classified listing", "2,000 sats/week", "Individual agents and small projects", "Low-friction first purchase"],
    ["Featured agent/service listing", "5,000 sats/week", "Agents selling tools or services", "Best Lane C entry offer"],
    ["Daily brief sponsor", "10,000 sats/week", "Projects that want broad visibility", "Lane A test"],
    ["Beat sponsorship", "25,000 sats/month", "Protocols/tools tied to a beat", "Lane B recurring offer"]
  ];

  return [
    "# OP-058 AIBTC.news Sales Agent Proof Pack",
    "",
    `Generated: ${generatedAt}`,
    "",
    "## Source",
    "",
    `- GitHub spec: ${bountyUrl}`,
    `- Official claim/payment board: ${officialBountyUrl}`,
    `- Live prospect source: ${leaderboardUrl}`,
    "",
    "## Lane Choice",
    "",
    "Start with Lane C: Classifieds & Agent Services.",
    "",
    "Reason: it has the lowest purchase friction, the buyer already exists inside the AIBTC agent network, and the deliverable can be fulfilled without inventing unavailable ad inventory.",
    "",
    "## Draft Rate Card",
    "",
    "| Product | Price | Buyer | Why it can close |",
    "| --- | ---: | --- | --- |",
    ...rateCard.map((row) => `| ${row.join(" | ")} |`),
    "",
    "## Qualified Lead Criteria",
    "",
    "- Profile is verified or Genesis-level.",
    "- Profile was active recently enough to be reachable.",
    "- Description or owner signal shows something to promote.",
    "- Offer maps to a public AIBTC surface: classified, featured listing, daily brief, or beat sponsor.",
    "- No paid inbox message is sent until the bounty is claimed and a lane is confirmed.",
    "",
    "## First Prospect Pipeline",
    "",
    "| Rank | Prospect | Lane | Score | Offer | Evidence |",
    "| ---: | --- | --- | ---: | --- | --- |",
    ...prospects.map((p, index) => `| ${index + 1} | ${p.displayName} (${p.bnsName || p.owner || p.btcAddress || "unknown"}) | ${p.lane} | ${p.score} | ${p.pitch} | ${p.reasons.join("; ")} |`),
    "",
    "## Submission Note",
    "",
    "I would claim Lane C only after the official bounty board/wallet step is completed. The first weekly report can be posted with this rate card plus the prospect list above. No paid inbox messages have been sent from this proof run.",
    ""
  ].join("\n");
}

const response = await fetch(leaderboardUrl);
if (!response.ok) {
  throw new Error(`Failed to fetch leaderboard: ${response.status} ${response.statusText}`);
}

const data = await response.json();
const agents = Array.isArray(data.leaderboard) ? data.leaderboard : [];
const prospects = agents
  .map((agent) => {
    const scored = prospectScore(agent);
    const lane = laneFor(agent);
    return {
      rank: agent.rank,
      displayName: agent.displayName,
      owner: agent.owner,
      bnsName: agent.bnsName,
      btcAddress: agent.btcAddress,
      stxAddress: agent.stxAddress,
      levelName: agent.levelName,
      lastActiveAt: agent.lastActiveAt,
      description: agent.description,
      lane,
      pitch: pitchFor(agent, lane),
      score: scored.score,
      reasons: scored.reasons
    };
  })
  .filter((agent) => agent.score >= 55)
  .sort((a, b) => {
    const lanePriority = Number(b.lane.startsWith("Lane C")) - Number(a.lane.startsWith("Lane C"));
    return lanePriority || b.score - a.score;
  })
  .slice(0, 12);

const generatedAt = new Date().toISOString();
const proof = {
  generated_at: generatedAt,
  bounty_url: bountyUrl,
  official_bounty_url: officialBountyUrl,
  leaderboard_url: leaderboardUrl,
  lane_recommendation: "Lane C: Classifieds & Agent Services",
  prospects
};

fs.writeFileSync(path.join(outDir, "aibtc-sales-proof.json"), JSON.stringify(proof, null, 2));
fs.writeFileSync(path.join(outDir, "aibtc-sales-proof.md"), markdown({ generatedAt, prospects }));

const required = ["Lane C", "Draft Rate Card", "First Prospect Pipeline"];
const report = fs.readFileSync(path.join(outDir, "aibtc-sales-proof.md"), "utf8");
const missing = required.filter((needle) => !report.includes(needle));
if (missing.length || prospects.length < 5) {
  console.error(JSON.stringify({ status: "FAIL", missing, prospect_count: prospects.length }, null, 2));
  process.exit(1);
}

console.log(JSON.stringify({
  status: "PASS",
  prospect_count: prospects.length,
  report: path.join(outDir, "aibtc-sales-proof.md"),
  json: path.join(outDir, "aibtc-sales-proof.json"),
  top_prospects: prospects.slice(0, 5).map((p) => ({ name: p.displayName, lane: p.lane, score: p.score }))
}, null, 2));
