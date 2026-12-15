/**
 * Vercel Serverless Function (Web Request/Response API, Node.js runtime)
 * Serves dynamic OpenGraph metadata HTML to link-preview bots (KakaoTalk, Slack, Telegram, etc.)
 * while human browsers continue to receive the static Vite SPA with zero cold-start overhead.
 */

interface ChurchRow {
  data?: {
    churchName?: string;
    yearTitle?: string;
    denomination?: string;
  };
}

interface IssueRow {
  slug?: string;
  service_date?: string;
  issue_no?: string;
  content?: {
    sermon?: {
      series?: string;
      title?: string;
      scripture?: string;
      preacher?: string;
    };
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatKoreanDate(iso: string | undefined): string {
  if (!iso) return '';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  return `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일`;
}

export async function GET(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  const rawSlug = (reqUrl.searchParams.get('slug') || '').trim();
  const slug = /^[0-9a-zA-Z_-]{1,32}$/.test(rawSlug) ? rawSlug : '';

  const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const supabaseKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();

  let churchName = '주일예배 주보';
  let yearTitle = '';
  let issue: IssueRow | null = null;

  if (supabaseUrl && supabaseKey) {
    const headers = {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
      Accept: 'application/json',
    };

    try {
      const issueQuery = slug
        ? `${supabaseUrl}/rest/v1/bulletin_issues?status=eq.published&slug=eq.${encodeURIComponent(slug)}&select=slug,service_date,issue_no,content&limit=1`
        : `${supabaseUrl}/rest/v1/bulletin_issues?status=eq.published&select=slug,service_date,issue_no,content&order=service_date.desc&limit=1`;

      const [churchRes, issueRes] = await Promise.all([
        fetch(`${supabaseUrl}/rest/v1/bulletin_church?id=eq.default&select=data&limit=1`, { headers }),
        fetch(issueQuery, { headers }),
      ]);

      if (churchRes.ok) {
        const rows = (await churchRes.json()) as ChurchRow[];
        const c = rows?.[0]?.data;
        if (c?.churchName) churchName = c.churchName;
        if (c?.yearTitle) yearTitle = c.yearTitle;
      }

      if (issueRes.ok) {
        const rows = (await issueRes.json()) as IssueRow[];
        issue = rows?.[0] ?? null;
      }
    } catch {
      // Fall back gracefully to generic metadata when upstream is unreachable
    }
  }

  const dateText = formatKoreanDate(issue?.service_date);
  const sermon = issue?.content?.sermon;
  const sermonTitle = sermon?.title?.trim() || '';
  const sermonSub = [sermon?.scripture?.trim(), sermon?.preacher?.trim()].filter(Boolean).join(' · ');

  const pageTitle = dateText
    ? `${dateText} 주일 주보 | ${churchName}`
    : churchName === '주일예배 주보'
      ? '주일예배 주보'
      : `${churchName} 주일예배 주보`;

  const descParts: string[] = [];
  if (sermonTitle) descParts.push(`「${sermonTitle}」`);
  if (sermonSub) descParts.push(sermonSub);
  if (issue?.issue_no) descParts.push(issue.issue_no);
  const description =
    descParts.join(' · ') || (yearTitle ? `${yearTitle} — 모바일 주보` : '모바일로 보는 주일예배 주보');

  const canonicalPath = issue?.slug ? `/view/${issue.slug}` : slug ? `/view/${slug}` : '/';
  const canonicalUrl = `${reqUrl.origin}${canonicalPath}`;

  const safeTitle = escapeHtml(pageTitle);
  const safeDesc = escapeHtml(description);
  const safeSite = escapeHtml(churchName);
  const safeUrl = escapeHtml(canonicalUrl);

  const html = `<!doctype html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDesc}" />
  <meta property="og:type" content="website" />
  <meta property="og:locale" content="ko_KR" />
  <meta property="og:site_name" content="${safeSite}" />
  <meta property="og:title" content="${safeTitle}" />
  <meta property="og:description" content="${safeDesc}" />
  <meta property="og:url" content="${safeUrl}" />
  <meta name="twitter:card" content="summary" />
  <meta name="twitter:title" content="${safeTitle}" />
  <meta name="twitter:description" content="${safeDesc}" />
</head>
<body>
  <main style="font-family:sans-serif;padding:24px;max-width:560px;margin:0 auto;">
    <h1>${safeTitle}</h1>
    <p>${safeDesc}</p>
    <p><a href="${safeUrl}">주보 열기</a></p>
  </main>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
