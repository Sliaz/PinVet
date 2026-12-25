import type { PinVetReport } from "../types.js";

/**
 * Safely embeds arbitrary JSON inside a <script type="application/json"> tag
 * by escaping characters that could break out of the script context.
 */
export function escapeJsonForScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function renderHtmlReport(report: PinVetReport): string {
  const safeJson = escapeJsonForScript(report);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>PinVet Audit Report</title>
  <style>
    :root {
      --bg: #0b1120;
      --surface: #111827;
      --surface-2: #1e293b;
      --border: #263248;
      --text: #e2e8f0;
      --muted: #94a3b8;
      --brand: #22d3ee;
      --mint: #34d399;
      --gold: #fbbf24;
      --coral: #f87171;
      --radius: 12px;
      --font: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: var(--font);
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .container { max-width: 1240px; margin: 0 auto; padding: 24px 20px 64px; }
    header {
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center;
      gap: 16px; padding-bottom: 20px; border-bottom: 1px solid var(--border);
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand-badge {
      background: linear-gradient(135deg, var(--brand), var(--mint));
      color: #04101f; font-weight: 800; padding: 6px 12px; border-radius: 8px;
      letter-spacing: 0.04em; font-family: var(--mono);
    }
    .subtitle { color: var(--muted); font-size: 0.9rem; margin: 2px 0 0; }
    .actions { display: flex; gap: 10px; flex-wrap: wrap; }
    button, select, input {
      font-family: inherit; font-size: 0.9rem; border-radius: 8px;
      border: 1px solid var(--border); background: var(--surface-2); color: var(--text);
      padding: 8px 12px;
    }
    button { cursor: pointer; font-weight: 600; transition: border-color 0.15s; }
    button:hover { border-color: var(--brand); }
    button.primary { background: var(--brand); color: #04101f; border-color: transparent; }
    .kpis {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px; margin: 20px 0;
    }
    .kpi {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: var(--radius); padding: 14px 16px;
    }
    .kpi-label { color: var(--muted); font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.05em; }
    .kpi-value { font-size: 1.6rem; font-weight: 700; margin-top: 4px; }
    .filters {
      display: flex; flex-wrap: wrap; gap: 10px; margin: 16px 0;
      background: var(--surface); padding: 12px; border-radius: var(--radius); border: 1px solid var(--border);
    }
    .filters input { flex: 1 1 240px; }
    .table-wrap {
      overflow-x: auto; background: var(--surface); border: 1px solid var(--border);
      border-radius: var(--radius);
    }
    table { width: 100%; border-collapse: collapse; text-align: left; table-layout: fixed; }
    th, td { padding: 11px 10px; border-bottom: 1px solid var(--border); vertical-align: middle; }
    th { font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); background: rgba(30,41,59,0.5); }
    col.col-rank { width: 42px; }
    col.col-biz { width: auto; }
    col.col-opp { width: 104px; }
    col.col-health { width: 74px; }
    col.col-tech { width: 78px; }
    col.col-fit { width: 82px; }
    col.col-signals { width: 112px; }
    col.col-contact { width: 96px; }
    td.col-biz { overflow: hidden; }
    .biz-name, .biz-url {
      display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    td.col-num, td.col-contact { white-space: nowrap; font-variant-numeric: tabular-nums; }
    @media (max-width: 900px) {
      table { min-width: 820px; }
    }
    tr.lead-row { cursor: pointer; }
    tr.lead-row:hover { background: rgba(34, 211, 238, 0.06); }
    .pill {
      display: inline-block; padding: 2px 9px; border-radius: 999px;
      font-size: 0.75rem; font-weight: 700; text-transform: uppercase; font-family: var(--mono);
    }
    .tier-high { background: rgba(248, 113, 113, 0.18); color: var(--coral); }
    .tier-medium { background: rgba(251, 191, 36, 0.18); color: var(--gold); }
    .tier-low { background: rgba(34, 211, 238, 0.18); color: var(--brand); }
    .tier-none { background: rgba(52, 211, 153, 0.18); color: var(--mint); }
    .status-pass { color: var(--mint); font-weight: 700; }
    .status-warn { color: var(--gold); font-weight: 700; }
    .status-fail { color: var(--coral); font-weight: 700; }
    .status-skip { color: var(--muted); }
    .src-badge {
      display: inline-block; font-size: 0.72rem; font-family: var(--mono);
      padding: 1px 6px; border-radius: 6px; background: var(--surface-2); color: var(--muted);
      margin-left: 6px;
    }
    .detail-cell { background: #0f172a; padding: 18px 20px; }
    .detail-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; }
    .card {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: 10px; padding: 14px 16px; min-width: 0; overflow-wrap: anywhere;
    }
    .card h3 { margin: 0 0 10px; font-size: 0.95rem; color: var(--brand); }
    .meta-list { list-style: none; padding: 0; margin: 0; font-size: 0.88rem; }
    .meta-list li { padding: 4px 0; border-bottom: 1px dashed rgba(148,163,184,0.15); overflow-wrap: anywhere; }
    .meta-list li:last-child { border-bottom: none; }
    .meta-list a { word-break: break-all; overflow-wrap: anywhere; }
    pre.codebox {
      white-space: pre-wrap; word-break: break-word; font-family: var(--mono);
      font-size: 0.82rem; background: #090e1a; padding: 12px; border-radius: 8px;
      border: 1px solid var(--border); max-height: 320px; overflow: auto;
    }
    .disclaimer { color: var(--gold); font-size: 0.8rem; margin-top: 8px; }
    a { color: var(--brand); text-decoration: none; }
    a:hover { text-decoration: underline; }
    .muted { color: var(--muted); font-size: 0.85rem; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div class="brand">
        <span class="brand-badge">PinVet</span>
        <div>
          <h1 style="margin:0;font-size:1.25rem;">Local-Business Audit & Opportunity Report</h1>
          <p class="subtitle" id="meta-subtitle"></p>
        </div>
      </div>
      <div class="actions">
        <button id="btn-export-csv" class="primary">Export Filtered CSV</button>
        <button id="btn-export-json">Export JSON</button>
      </div>
    </header>

    <section class="kpis" id="kpi-strip"></section>

    <section class="filters">
      <input id="search-input" type="search" placeholder="Search business name, URL, category, or address..." />
      <select id="tier-filter">
        <option value="all">All Opportunity Tiers</option>
        <option value="high">High Opportunity</option>
        <option value="medium">Medium Opportunity</option>
        <option value="low">Low Opportunity</option>
        <option value="none">None / Strong Site</option>
      </select>
      <select id="site-filter">
        <option value="all">All Websites</option>
        <option value="has_website">Has Website</option>
        <option value="no_website">No Website</option>
      </select>
      <select id="sort-select">
        <option value="rank">Sort: Rank (Default)</option>
        <option value="opportunity">Sort: Technical Opportunity</option>
        <option value="health">Sort: Site Health (Low to High)</option>
        <option value="fit">Sort: Criteria Fit</option>
        <option value="trust">Sort: Rating & Reviews</option>
        <option value="name">Sort: Business Name</option>
      </select>
    </section>

    <div class="table-wrap">
      <table>
        <colgroup>
          <col class="col-rank" />
          <col class="col-biz" />
          <col class="col-opp" />
          <col class="col-health" />
          <col class="col-tech" />
          <col class="col-fit" />
          <col class="col-signals" />
          <col class="col-contact" />
        </colgroup>
        <thead>
          <tr>
            <th>#</th>
            <th>Business</th>
            <th>Opportunity</th>
            <th>Health</th>
            <th>Tech Opp</th>
            <th>Criteria Fit</th>
            <th>Public Signals</th>
            <th>Contact</th>
          </tr>
        </thead>
        <tbody id="leads-tbody"></tbody>
      </table>
    </div>
  </div>

  <script id="pinvet-data" type="application/json">${safeJson}</script>
  <script>
    (function () {
      const report = JSON.parse(document.getElementById("pinvet-data").textContent || "{}");
      const leads = Array.isArray(report.leads) ? report.leads : [];
      let expandedId = null;

      function el(tag, attrs, text) {
        const node = document.createElement(tag);
        if (attrs) {
          for (const [k, v] of Object.entries(attrs)) {
            if (k === "class") node.className = v;
            else node.setAttribute(k, v);
          }
        }
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
      }

      function safeHref(url) {
        if (typeof url !== "string") return null;
        const trimmed = url.trim();
        if (/^(https?:|mailto:|tel:)/i.test(trimmed)) return trimmed;
        return null;
      }

      function escapeCsvCell(raw) {
        if (raw === null || raw === undefined) return "";
        let str = String(raw);
        if (typeof raw === "string" && /^[=+\\-@\\t\\r]/.test(str)) str = "'" + str;
        if (/[",\\r\\n]/.test(str)) return '"' + str.replace(/"/g, '""') + '"';
        return str;
      }

      function downloadFile(filename, content, mime) {
        const blob = new Blob([content], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }

      // Header subtitle
      const sub = document.getElementById("meta-subtitle");
      sub.textContent = "Generated " + (report.generatedAt || "") + " • PinVet v" + (report.toolVersion || "0.1.0");

      // KPIs
      const kpiStrip = document.getElementById("kpi-strip");
      const s = report.summary || {};
      const kpis = [
        ["Total Audited", s.totalBusinesses ?? leads.length],
        ["Avg Site Health", (s.avgHealthScore ?? 0) + " / 100"],
        ["High Opportunity", s.highOpportunityCount ?? 0],
        ["No Website", s.withoutWebsite ?? 0],
        ["Unreachable", s.unreachable ?? 0],
      ];
      for (const [label, val] of kpis) {
        const card = el("div", { class: "kpi" });
        card.appendChild(el("div", { class: "kpi-label" }, label));
        card.appendChild(el("div", { class: "kpi-value" }, val));
        kpiStrip.appendChild(card);
      }

      function getFilteredLeads() {
        const q = document.getElementById("search-input").value.trim().toLowerCase();
        const tier = document.getElementById("tier-filter").value;
        const site = document.getElementById("site-filter").value;
        const sort = document.getElementById("sort-select").value;

        let list = leads.filter((l) => {
          if (tier !== "all" && l.scoring.opportunityTier !== tier) return false;
          if (site === "no_website" && l.audit.status !== "no_website") return false;
          if (site === "has_website" && l.audit.status === "no_website") return false;
          if (q) {
            const hay = [
              l.business.name,
              l.business.website.value || "",
              l.business.category.value || "",
              l.business.address.value || "",
            ].join(" ").toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        list = list.slice().sort((a, b) => {
          if (sort === "opportunity") return b.scoring.technicalOpportunity.score - a.scoring.technicalOpportunity.score;
          if (sort === "health") return a.scoring.healthScore - b.scoring.healthScore;
          if (sort === "fit") return b.scoring.criteriaFit.score - a.scoring.criteriaFit.score;
          if (sort === "trust") {
            const ra = a.scoring.publicSignals.rating.value ?? 0;
            const rb = b.scoring.publicSignals.rating.value ?? 0;
            if (rb !== ra) return rb - ra;
            return (b.scoring.publicSignals.reviewCount.value ?? 0) - (a.scoring.publicSignals.reviewCount.value ?? 0);
          }
          if (sort === "name") return a.business.name.localeCompare(b.business.name);
          return a.rank - b.rank;
        });
        return list;
      }

      function renderDetailRow(lead) {
        const tr = el("tr");
        const td = el("td", { colspan: "8", class: "detail-cell" });
        const grid = el("div", { class: "detail-grid" });

        // Card 1: Business & Provenance
        const cBiz = el("div", { class: "card" });
        cBiz.appendChild(el("h3", null, "Business & Field Provenance"));
        const ulBiz = el("ul", { class: "meta-list" });
        const fields = [
          ["Website", lead.business.website],
          ["Phone", lead.business.phone],
          ["Email", lead.business.email],
          ["WhatsApp", lead.business.whatsapp],
          ["Category", lead.business.category],
          ["Address", lead.business.address],
          ["Listing URL", lead.business.sourceListingUrl],
        ];
        for (const [label, field] of fields) {
          const li = el("li");
          li.appendChild(el("strong", null, label + ": "));
          const val = field && field.value ? String(field.value) : "Not found";
          const href = field && field.value && (label === "Website" || label === "Listing URL" || label === "WhatsApp") ? safeHref(field.value) : null;
          if (href) {
            li.appendChild(el("a", { href, target: "_blank", rel: "noopener noreferrer" }, val));
          } else {
            li.appendChild(el("span", null, val));
          }
          li.appendChild(el("span", { class: "src-badge" }, field ? field.source : "missing"));
          ulBiz.appendChild(li);
        }
        cBiz.appendChild(ulBiz);
        grid.appendChild(cBiz);

        // Card 2: Explainable 3D Scoring
        const cScore = el("div", { class: "card" });
        cScore.appendChild(el("h3", null, "Explainable Scoring"));
        const ulScore = el("ul", { class: "meta-list" });
        for (const line of lead.scoring.rankExplanation || []) {
          ulScore.appendChild(el("li", null, line));
        }
        for (const r of lead.scoring.technicalOpportunity.reasons || []) {
          ulScore.appendChild(el("li", null, "• " + r));
        }
        for (const m of lead.scoring.technicalOpportunity.missingData || []) {
          ulScore.appendChild(el("li", { class: "muted" }, "Missing: " + m));
        }
        cScore.appendChild(ulScore);
        cScore.appendChild(el("div", { class: "disclaimer" }, lead.scoring.publicSignals.note));
        grid.appendChild(cScore);

        // Card 3: Audit Checks
        const cAudit = el("div", { class: "card" });
        cAudit.appendChild(el("h3", null, "Deterministic Audit Checks"));
        const ulAudit = el("ul", { class: "meta-list" });
        if (!lead.audit.checks || lead.audit.checks.length === 0) {
          ulAudit.appendChild(el("li", { class: "muted" }, "Status: " + lead.audit.status));
        } else {
          for (const ch of lead.audit.checks) {
            const li = el("li");
            li.appendChild(el("span", { class: "status-" + ch.status }, "[" + ch.status.toUpperCase() + "] "));
            li.appendChild(el("strong", null, ch.label + " (" + ch.score + "): "));
            li.appendChild(el("span", null, ch.summary));
            ulAudit.appendChild(li);
          }
        }
        for (const w of lead.audit.warnings || []) {
          ulAudit.appendChild(el("li", { class: "disclaimer" }, "Warning: " + w));
        }
        cAudit.appendChild(ulAudit);
        grid.appendChild(cAudit);

        // Optional Card 4: Contact Schedule
        if (lead.schedule) {
          const cSch = el("div", { class: "card" });
          cSch.appendChild(el("h3", null, "Suggested Contact Windows"));
          const ulSch = el("ul", { class: "meta-list" });
          ulSch.appendChild(el("li", { class: "muted" }, "Hours source: " + lead.schedule.hoursSource + " • Holidays: " + lead.schedule.holidaySource));
          for (const w of lead.schedule.recommendedWindows || []) {
            ulSch.appendChild(el("li", null, w.dayLabel + " " + w.dateIso + " • " + w.startLocal + "–" + w.endLocal + " (" + w.timezone + ") — " + w.reason));
          }
          for (const h of lead.schedule.avoidedHolidays || []) {
            ulSch.appendChild(el("li", { class: "muted" }, "Avoided holiday: " + h.date + " (" + h.name + ")"));
          }
          cSch.appendChild(ulSch);
          cSch.appendChild(el("div", { class: "disclaimer" }, lead.schedule.disclaimer));
          grid.appendChild(cSch);
        }

        // Optional Card 5: Outreach Draft
        if (lead.outreach) {
          const cOut = el("div", { class: "card" });
          cOut.appendChild(el("h3", null, "Outreach Draft (" + lead.outreach.channel + " • " + lead.outreach.language.toUpperCase() + ")"));
          const fullText = (lead.outreach.subject ? "Subject: " + lead.outreach.subject + "\\n\\n" : "") + lead.outreach.body;
          cOut.appendChild(el("pre", { class: "codebox" }, fullText));
          const copyBtn = el("button", null, "Copy Outreach Draft");
          copyBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            navigator.clipboard?.writeText(fullText);
            copyBtn.textContent = "Copied!";
            setTimeout(() => (copyBtn.textContent = "Copy Outreach Draft"), 1500);
          });
          cOut.appendChild(copyBtn);
          if (lead.outreach.missingInfoPrompts && lead.outreach.missingInfoPrompts.length > 0) {
            cOut.appendChild(el("div", { class: "muted", style: "margin-top:8px;" }, "Tips: " + lead.outreach.missingInfoPrompts.join(" ")));
          }
          cOut.appendChild(el("div", { class: "disclaimer" }, lead.outreach.disclaimer));
          grid.appendChild(cOut);
        }

        // Optional Card 6: AI Build Prompt
        if (lead.buildPrompt) {
          const cPrompt = el("div", { class: "card" });
          cPrompt.appendChild(el("h3", null, lead.buildPrompt.title));
          cPrompt.appendChild(el("pre", { class: "codebox" }, lead.buildPrompt.prompt));
          const copyBtn = el("button", null, "Copy AI Build Prompt");
          copyBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            navigator.clipboard?.writeText(lead.buildPrompt.prompt);
            copyBtn.textContent = "Copied!";
            setTimeout(() => (copyBtn.textContent = "Copy AI Build Prompt"), 1500);
          });
          cPrompt.appendChild(copyBtn);
          if (Array.isArray(lead.buildPrompt.modelRecommendations) && lead.buildPrompt.modelRecommendations.length > 0) {
            const ulRec = el("ul", { class: "meta-list", style: "margin-top:10px;" });
            for (const rec of lead.buildPrompt.modelRecommendations) {
              const li = el("li");
              li.appendChild(el("strong", null, rec.phase.toUpperCase() + ": "));
              li.appendChild(el("span", null, rec.recommendedTier + " — " + rec.why));
              ulRec.appendChild(li);
            }
            cPrompt.appendChild(ulRec);
          }
          cPrompt.appendChild(el("div", { class: "muted", style: "margin-top:8px;" }, lead.buildPrompt.skillsNote));
          grid.appendChild(cPrompt);
        }

        td.appendChild(grid);
        tr.appendChild(td);
        return tr;
      }

      function renderTable() {
        const tbody = document.getElementById("leads-tbody");
        tbody.textContent = "";
        const filtered = getFilteredLeads();

        for (const lead of filtered) {
          const tr = el("tr", { class: "lead-row" });
          tr.appendChild(el("td", null, lead.rank));

          const nameTd = el("td", { class: "col-biz" });
          const bizUrl = lead.business.website.value || "No website";
          nameTd.appendChild(el("strong", { class: "biz-name", title: lead.business.name }, lead.business.name));
          nameTd.appendChild(el("div", { class: "muted biz-url", title: bizUrl }, bizUrl));
          tr.appendChild(nameTd);

          const tierTd = el("td");
          tierTd.appendChild(el("span", { class: "pill tier-" + lead.scoring.opportunityTier }, lead.scoring.opportunityTier));
          tr.appendChild(tierTd);

          tr.appendChild(el("td", { class: "col-num" }, lead.scoring.healthScore + "/100"));
          tr.appendChild(el("td", { class: "col-num" }, lead.scoring.technicalOpportunity.score + "/100"));
          tr.appendChild(el("td", { class: "col-num" }, lead.scoring.criteriaFit.score + "/100"));

          const sig = lead.scoring.publicSignals;
          const sigText = sig.rating.value !== null ? sig.rating.value + " ★ (" + (sig.reviewCount.value ?? 0) + ")" : "—";
          tr.appendChild(el("td", { class: "muted" }, sigText));

          const channels = [];
          if (lead.business.phone.value) channels.push("tel");
          if (lead.business.email.value) channels.push("email");
          if (lead.business.whatsapp.value) channels.push("wa");
          tr.appendChild(el("td", { class: "muted col-contact" }, channels.join(", ") || "none"));

          tr.addEventListener("click", () => {
            expandedId = expandedId === lead.business.id ? null : lead.business.id;
            renderTable();
          });

          tbody.appendChild(tr);
          if (expandedId === lead.business.id) {
            tbody.appendChild(renderDetailRow(lead));
          }
        }
      }

      document.getElementById("search-input").addEventListener("input", renderTable);
      document.getElementById("tier-filter").addEventListener("change", renderTable);
      document.getElementById("site-filter").addEventListener("change", renderTable);
      document.getElementById("sort-select").addEventListener("change", renderTable);

      document.getElementById("btn-export-json").addEventListener("click", () => {
        downloadFile("pinvet-report.json", JSON.stringify(report, null, 2), "application/json");
      });

      document.getElementById("btn-export-csv").addEventListener("click", () => {
        const filtered = getFilteredLeads();
        const headers = ["rank", "name", "website", "opportunity_tier", "health_score", "technical_opportunity", "criteria_fit", "phone", "email"];
        const lines = [headers.join(",")];
        for (const l of filtered) {
          lines.push([
            l.rank,
            l.business.name,
            l.business.website.value || "",
            l.scoring.opportunityTier,
            l.scoring.healthScore,
            l.scoring.technicalOpportunity.score,
            l.scoring.criteriaFit.score,
            l.business.phone.value || "",
            l.business.email.value || "",
          ].map(escapeCsvCell).join(","));
        }
        downloadFile("pinvet-report.csv", lines.join("\\r\\n") + "\\r\\n", "text/csv;charset=utf-8");
      });

      renderTable();
    })();
  </script>
</body>
</html>
`;
}
