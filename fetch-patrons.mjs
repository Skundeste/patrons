import { writeFile } from "node:fs/promises";

const API = "https://www.patreon.com/api/oauth2/v2";
const TOKEN = (process.env.PATREON_TOKEN || "").trim();

if (!TOKEN) {
  console.error("PATREON_TOKEN manquant (ajoute-le dans Settings > Secrets and variables > Actions).");
  process.exit(1);
}

const headers = {
  Authorization: `Bearer ${TOKEN}`,
  "User-Agent": "KnowhiesPatronsBot"
};

const MEMBER_FIELDS = "fields%5Bmember%5D=full_name,patron_status,currently_entitled_amount_cents";
const PAGE = "page%5Bcount%5D=500";
const SORT = "sort=-currently_entitled_amount_cents";

async function getJson(url) {
  const res = await fetch(url, { headers });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} sur ${url}\n${text}`);
  }
  return JSON.parse(text);
}

async function run() {
  const campaigns = await getJson(`${API}/campaigns`);
  if (!campaigns.data || campaigns.data.length === 0) {
    throw new Error("Aucune campagne Patreon associée à ce token.");
  }
  const campaignId = campaigns.data[0].id;

  const base = `${API}/campaigns/${campaignId}/members?${MEMBER_FIELDS}&${PAGE}&${SORT}`;
  let url = base;
  const patrons = [];

  while (url) {
    const page = await getJson(url);
    for (const member of page.data || []) {
      const a = member.attributes || {};
      if (a.patron_status !== "active_patron") continue;
      patrons.push({
        name: a.full_name || "(sans nom)",
        cents: a.currently_entitled_amount_cents || 0
      });
    }
    const next = page.meta && page.meta.pagination && page.meta.pagination.cursors
      ? page.meta.pagination.cursors.next
      : null;
    url = next ? `${base}&page%5Bcursor%5D=${encodeURIComponent(next)}` : null;
  }

  const out = {
    updated: new Date().toISOString(),
    count: patrons.length,
    patrons
  };

  await writeFile("patrons.json", JSON.stringify(out, null, 2));
  console.log(`patrons.json écrit : ${patrons.length} abonné(s) actif(s).`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
