/**
 * A mock StudentVUE portal for development, end-to-end tests and README
 * screenshots. It serves the same pages and endpoints Prism talks to, in the
 * same formats (embedded GBFocusData, DevExtreme grid scripts, ASP.NET `{ d }`
 * envelopes, XMLDoRequest), from the invented student in data.ts.
 *
 *   npm run mock         serves http://localhost:8787 (any username/password signs in)
 *
 * It computes the "official" grade the way StudentVUE does (including a
 * category total that contains work hidden from the portal, and rounding to
 * one decimal), so Prism's own math is tested against an independent answer.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { CLASSES, DISTRICT, PERIODS, STUDENTS, type AssignmentSpec, type ClassSpec, type StudentSpec } from './data.ts';

const DAY = 864e5;
const STANDARD: [string, number][] = [['A', 90], ['B', 80], ['C', 70], ['D', 60], ['F', 0]];
const IGNORED = new Set(['excused', 'nfg', 'dropped']);

/** Flipped by /__demo/post so screenshots can show grades that arrived since the last visit. */
let posted = false;
const sessions = new Map<string, { student: StudentSpec; classId?: number }>();
const classesOf = (student: StudentSpec) => CLASSES.filter((c) => student.classes.includes(c.id));

const date = (daysAgo: number) => {
  const d = new Date(Date.now() - daysAgo * DAY);
  return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
};
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const gbId = (cls: ClassSpec, i: number) => cls.id * 100 + i;

function periodOf(gu: string | undefined) {
  return PERIODS.find((p) => p.gu === gu) ?? PERIODS[PERIODS.length - 1]!;
}

function assignmentsIn(cls: ClassSpec, gu: string | undefined): [AssignmentSpec, number][] {
  const p = periodOf(gu);
  return cls.assignments
    .map((a, i) => [a, i] as [AssignmentSpec, number])
    .filter(([a]) => a[2] <= p.from && a[2] >= p.to && (posted || a[5] !== 'unposted'));
}

/** Missing work is entered as a zero, as teachers do. */
const scoreOf = (a: AssignmentSpec) => (a[5] === 'missing' && a[4] === null ? 0 : a[4]);

/** StudentVUE's own grade: category totals (hidden work included), weighted or total points, rounded to 0.1. */
export function officialGrade(cls: ClassSpec, list: [AssignmentSpec, number][]) {
  const totals = new Map<string, { points: number; possible: number }>();
  for (const [a] of list) {
    const score = scoreOf(a);
    if (score === null || IGNORED.has(a[5] ?? '')) continue;
    const t = totals.get(a[1]) ?? { points: 0, possible: 0 };
    t.points += score;
    t.possible += a[3];
    totals.set(a[1], t);
  }
  const weighted = Object.keys(cls.weights).length > 0;
  let exact: number | undefined;
  if (weighted) {
    let sum = 0;
    let weight = 0;
    for (const [name, w] of Object.entries(cls.weights)) {
      const t = totals.get(name);
      if (!t || t.possible <= 0) continue;
      sum += (t.points / t.possible) * w;
      weight += w;
    }
    exact = weight > 0 ? (sum / weight) * 100 : undefined;
  } else {
    let points = 0;
    let possible = 0;
    for (const t of totals.values()) {
      points += t.points;
      possible += t.possible;
    }
    exact = possible > 0 ? (points / possible) * 100 : undefined;
  }
  const pct = exact === undefined ? undefined : Math.round(exact * 10) / 10;
  const scale = cls.scale ?? STANDARD;
  const mark = pct === undefined ? undefined : scale.find(([, min]) => pct >= min)?.[0];
  return { pct, mark, totals, weighted };
}

function categoryNames(cls: ClassSpec): string[] {
  return Object.keys(cls.weights).length ? Object.keys(cls.weights) : [...new Set(cls.assignments.map((a) => a[1]))];
}

function gridRow(cls: ClassSpec, a: AssignmentSpec, i: number) {
  const [name, category, days, possible, , flag, note] = a;
  const score = scoreOf(a);
  let gbScore = score === null ? 'Not Graded' : `${score} out of ${possible}`;
  let gbPoints = score === null ? `${possible.toFixed(4)} Points Possible` : `${score.toFixed(2)} / ${possible.toFixed(4)}`;
  if (flag === 'missing') gbScore = 'Missing';
  if (flag === 'excused') {
    gbScore = 'Excused';
    gbPoints = `${possible.toFixed(4)} Points Possible`;
  }
  if (possible === 0 && score !== null) {
    gbScore = String(score);
    gbPoints = score.toFixed(2);
  }
  const notes = [note, flag === 'nfg' ? '(Not For Grading)' : undefined].filter(Boolean).join(' ');
  return {
    gradeBookId: gbId(cls, i),
    GBAssignment: JSON.stringify({ value: name }),
    GBAssignmentType: category,
    Date: date(days),
    DueDate: date(days),
    GBScore: gbScore,
    GBPoints: gbPoints,
    GBNotes: notes,
  };
}

export function classDetailHtml(cls: ClassSpec, gu: string | undefined): string {
  const list = assignmentsIn(cls, gu);
  const grade = officialGrade(cls, list);
  const rows = list.filter(([a]) => a[5] !== 'hidden').map(([a, i]) => gridRow(cls, a, i));
  const chart = categoryNames(cls).map((name) => {
    const t = grade.totals.get(name);
    return {
      Category: name,
      PctOfGrade: (cls.weights[name] ?? 0).toFixed(3),
      Points: (t?.points ?? 0).toFixed(2),
      PointsPossible: (t?.possible ?? 0).toFixed(2),
      CategoryGrade: t && t.possible ? ((t.points / t.possible) * 100).toFixed(1) : '',
    };
  });
  return `<div class="gb-class-details">
  <div id="current-grade" class="grade-summary"><span class="mark">${grade.mark ?? 'N/A'}</span> <span class="score">${grade.pct === undefined ? 'N/A' : `${grade.pct}%`}</span></div>
  <div class="grade-chart" data-data-source='${esc(JSON.stringify(chart))}'></div>
  <div id="AssignmentsGrid"></div>
  <script>
    PXP.Gradebook.Init();
    $('#AssignmentsGrid').dxDataGrid({ dataSource: ${JSON.stringify(rows)}, columnAutoWidth: true });
  </script>
</div>`;
}

export function classData(cls: ClassSpec, gu: string | undefined) {
  const list = assignmentsIn(cls, gu);
  const grade = officialGrade(cls, list);
  const names = categoryNames(cls);
  const idOf = (name: string) => cls.id * 10 + names.indexOf(name);
  return {
    classId: cls.id,
    className: cls.name,
    isAssignmentWeightingOn: grade.weighted,
    percentageRoundingOn: true,
    percentageRoundingPlaces: 1,
    measureTypes: names.map((name) => ({ id: idOf(name), name, weight: cls.weights[name] ?? 0 })),
    measureTypeGrades: names.map((name) => {
      const t = grade.totals.get(name);
      return {
        measureTypeId: idOf(name),
        measureTypeWeight: cls.weights[name] ?? 0,
        points: t?.points ?? 0,
        pointsPossible: t?.possible ?? 0,
      };
    }),
    assignments: list.map(([a, i]) => ({
      gradeBookId: gbId(cls, i),
      assignmentName: a[0],
      measureTypeId: idOf(a[1]),
      score: scoreOf(a) === null ? '' : String(scoreOf(a)),
      pointsPossible: a[3],
      maxValue: a[3],
      dueDate: date(a[2]),
      excused: a[5] === 'excused',
      isForGrading: a[5] !== 'nfg',
      isGradeBookMissingMark: a[5] === 'missing',
      dropScoreText: a[5] === 'dropped' ? 'Dropped' : null,
      hideInPortal: a[5] === 'hidden',
      publicNote: a[6] ?? '',
    })),
    classGrades: [{ calculatedMark: grade.mark ?? '', totalWeightedPercentage: grade.pct ?? '' }],
    students: [{ calculatedMark: grade.mark ?? '', percentage: grade.pct ?? '' }],
    reportCardScoreTypes: (cls.scale ?? STANDARD).map(([score, minimumValue]) => ({ score, minimumValue })),
  };
}

const NAV = [
  ['PXP2_Attendance.aspx', 'Attendance'],
  ['PXP2_ClassSchedule.aspx', 'Class Schedule'],
  ['PXP2_Documents.aspx', 'Documents'],
  ['PXP2_ReportCard.aspx', 'Report Card'],
  ['PXP2_CourseHistory.aspx', 'Course History'],
];

function page(title: string, body: string): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>body{font:15px/1.5 Arial,sans-serif;margin:0;background:#eef1f5;color:#1d2733}header{background:#1f4e79;color:#fff;padding:14px 24px}
header a{color:#cfe3ff;margin-right:16px}main{max-width:900px;margin:24px auto;background:#fff;padding:24px;border:1px solid #d5dbe3}
.field{display:block;margin:10px 0}input[type=text],input[type=password]{padding:6px;width:260px}</style></head><body>${body}</body></html>`;
}

function navHtml(): string {
  return `<nav>${NAV.map(([href, name]) => `<a href="${href}?AGU=0" data-desc="${name}">${name}</a>`).join('')}<a href="PXP2_Logout.aspx">Log Out</a></nav>`;
}

function gradebookHtml(student: StudentSpec): string {
  const focus = {
    Schools: [
      {
        SchoolID: 101,
        SchoolName: student.school,
        GradingPeriods: PERIODS.map((p, i) => ({
          GU: p.gu,
          Name: p.name,
          GroupName: 'Regular',
          StartDate: date(p.from),
          EndDate: date(p.to),
          OrgYearGU: 'DEMO-OY',
          MarkPeriods: [{ GU: `${p.gu}-MP` }],
          defaultFocus: i === PERIODS.length - 1,
        })),
      },
    ],
  };
  const headers = classesOf(student).map(
    (c) => `<div class="row gb-class-header gb-class-row" data-guid="${c.id}">
  <button class="btn btn-link course-title">${c.period}: ${esc(c.name)}</button>
  <div class="teacher-room">Room: ${c.room}</div>
  <span class="teacher">${esc(c.teacher)}</span> <a href="mailto:${c.email}">email</a>
</div>`,
  ).join('\n');
  return page(
    'StudentVUE - Grade Book',
    `<header><b>${DISTRICT}</b> ${navHtml()}</header><main><h1>Grade Book</h1>${headers}</main>
<script>var PXP = window.PXP || {}; PXP.GBFocusData = ${JSON.stringify(focus)};</script>`,
  );
}

function loginHtml(error = ''): string {
  return page(
    `${DISTRICT} - StudentVUE`,
    `<header><span class="district-name">${DISTRICT}</span></header><main>
<form method="post" action="PXP2_Login_Student.aspx?regenerateSessionId=True" id="aspnetForm">
<h1>StudentVUE</h1>
${error ? `<span id="ctl00_MainContent_ERROR" class="ERROR">${error}</span>` : ''}
<label class="field">User Name <input type="text" name="ctl00$MainContent$username" id="ctl00_MainContent_username"></label>
<label class="field">Password <input type="password" name="ctl00$MainContent$password" id="ctl00_MainContent_password"></label>
<input type="submit" name="ctl00$MainContent$Submit1" value="Log In" id="ctl00_MainContent_Submit1">
<p><a href="PXP2_ForgotPassword.aspx">Forgot Password?</a> <a href="PXP2_Login_Parent.aspx">I am a parent</a></p>
</form></main>`,
  );
}

const readBody = (req: IncomingMessage) =>
  new Promise<string>((resolve) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => resolve(body));
  });

function sessionOf(req: IncomingMessage) {
  const id = req.headers.cookie?.match(/ASP\.NET_SessionId=([^;]+)/)?.[1];
  return id ? sessions.get(id) : undefined;
}

function send(res: ServerResponse, status: number, body: string, type = 'text/html; charset=utf-8', headers: Record<string, string> = {}) {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', ...headers }).end(body);
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = url.pathname.replace(/^\/+/, '');
  const session = sessionOf(req);
  const json = (data: unknown) => send(res, 200, JSON.stringify(data), 'application/json; charset=utf-8');

  if (path === '' || /^PXP2_Login_(Student|Parent)\.aspx$/i.test(path)) {
    if (req.method === 'POST') {
      const form = new URLSearchParams(await readBody(req));
      if (!form.get('ctl00$MainContent$password')) return send(res, 200, loginHtml('Invalid user ID or password.'));
      const id = Math.random().toString(36).slice(2);
      const who = /jamie/i.test(form.get('ctl00$MainContent$username') ?? '') ? STUDENTS.jamie : STUDENTS.alex;
      sessions.set(id, { student: who });
      return send(res, 302, '', 'text/plain', {
        location: 'Home_PXP2.aspx',
        'set-cookie': `ASP.NET_SessionId=${id}; Path=/; HttpOnly`,
      });
    }
    return send(res, 200, loginHtml());
  }
  if (path === '__demo/post' || path === '__demo/reset') {
    posted = path === '__demo/post';
    return send(res, 204, '', 'text/plain');
  }
  if (path === 'PXP2_Logout.aspx' || path === '__expire') {
    sessions.clear();
    return send(res, 302, '', 'text/plain', { location: 'PXP2_Login_Student.aspx?regenerateSessionId=True' });
  }

  // Everything else needs a session, like the real portal.
  if (!session) {
    if (req.method === 'GET') return send(res, 302, '', 'text/plain', { location: 'PXP2_Login_Student.aspx?regenerateSessionId=True' });
    return send(res, 200, loginHtml());
  }

  if (/^(Home_PXP2|PXP2_Gradebook)\.aspx$/i.test(path)) return send(res, 200, gradebookHtml(session.student));

  if (/^Service\/RTCommunication\.asmx\/XMLDoRequest$/i.test(path)) {
    const summary = {
      students: [{ name: session.student.name, studentGU: session.student.studentGU, agu: 0, schoolName: session.student.school, grade: session.student.grade }],
    };
    return send(res, 200, `<RT><JSON_RESPONSE><![CDATA[${JSON.stringify(summary)}]]></JSON_RESPONSE></RT>`, 'text/xml');
  }

  if (/^service\/PXP2Communication\.asmx\/GradebookFocusClassInfo$/i.test(path)) {
    const { request } = JSON.parse((await readBody(req)) || '{}');
    session.classId = undefined;
    const period = periodOf(request?.gradingPeriodGU);
    return json({
      d: {
        Data: { Classes: classesOf(session.student).map((c) => ({ ID: c.id, Name: c.name, TeacherName: c.teacher })) },
        FOCUS_KEY: `demo-${period.gu}`,
      },
    });
  }

  if (/^service\/PXP2Communication\.asmx\/LoadControl$/i.test(path)) {
    const { request } = JSON.parse((await readBody(req)) || '{}');
    const cls = classesOf(session.student).find((c) => c.id === Number(request?.parameters?.classID));
    if (!cls) return json({ d: { Error: 'Class not found.' } });
    session.classId = cls.id;
    return json({ d: { Data: { html: classDetailHtml(cls, request?.parameters?.gradePeriodGU) } } });
  }

  if (/^api\/GB\/ClientSideData\/Transfer$/i.test(path)) {
    await readBody(req);
    // Like the real endpoint, this answers for whichever class the session opened last.
    const cls = CLASSES.find((c) => c.id === session.classId);
    const gu = String(req.headers['focus_key'] ?? '').replace(/^demo-/, '') || undefined;
    return cls ? json(classData(cls, gu)) : json({});
  }

  if (/^PXP2_\w+\.aspx$/i.test(path)) {
    const name = NAV.find(([href]) => href === path)?.[1] ?? path.replace(/^PXP2_|\.aspx$/g, '');
    return send(res, 200, page(`StudentVUE - ${name}`, `<header><b>${DISTRICT}</b> ${navHtml()}</header><main><h1>${esc(name)}</h1><p>This page is part of the demo portal.</p></main>`));
  }

  send(res, 404, 'Not found', 'text/plain');
}

/** Starts the mock portal. Port 0 picks a free one. */
export function startMockPortal(port = 0, host = '127.0.0.1'): Promise<{ server: Server; url: string }> {
  const server = createServer((req, res) => {
    handle(req, res).catch((err: unknown) => send(res, 500, String(err), 'text/plain'));
  });
  return new Promise((resolve) =>
    server.listen(port, host, () => {
      const address = server.address() as { port: number };
      resolve({ server, url: `http://${host}:${address.port}` });
    }),
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT ?? 8787);
  startMockPortal(port).then(({ url }) => {
    console.log(`Mock StudentVUE portal: ${url}/PXP2_Login_Student.aspx`);
    console.log('Sign in with any username and password. Load dist/ as an unpacked extension first.');
  });
}
