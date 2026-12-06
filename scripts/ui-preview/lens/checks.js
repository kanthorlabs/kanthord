const fs = require('fs');
const path = require('path');
const nav = require('./h_nav.js');
const { parse } = require('../h_core.js');
const { mount, html, dom, text, all, find, click, send, type, links, flush } = nav;

const DIR = require('path').join(__dirname, '..') + '/kd-ui/project/';
const boards = fs.readdirSync(DIR).filter((f) => f.endsWith('.dc.html'));
const CHAT_BOARDS = ['MissionChat.dc.html', 'Plan.dc.html', 'PlanFresh.dc.html', 'PlanResume.dc.html', 'Team.dc.html', 'Invite.dc.html'];
const SESSION_KEYS = ['called', 'yumi', 'caller', 'chain', 'feature', 'stopped', 'failed'];
const FROM_RE = /^[A-Za-z]+\.dc\.html(#[a-z0-9-]+)?$/;
const read = (f) => fs.readFileSync(DIR + f, 'utf8');
const results = [];
const record = (id, errs) => { results.push({ id, errs }); console.log(errs.length ? 'FAIL ' + id + ' ' + errs[0] + (errs.length > 1 ? ' (+' + (errs.length - 1) + ' more)' : '') : 'PASS ' + id); if (errs.length > 1) errs.slice(1, 6).forEach((e) => console.log('     ' + e)); };
const run = (id, fn) => { const errs = []; try { fn(errs); } catch (e) { errs.push('THROW ' + (e && e.message)); } record(id, errs); };
const templateTree = (f) => parse(read(f).match(/<x-dc>([\s\S]*)<\/x-dc>/)[1]);
const attrOf = (n, name) => { const m = (n.attrs || '').match(new RegExp('(?:^|\\s)' + name + '="([^"]*)"')); return m ? m[1] : null; };
const walkTree = (n, fn, anc) => { anc = anc || []; if (n.text !== undefined) return; fn(n, anc); n.kids.forEach((k) => walkTree(k, fn, anc.concat([n]))); };
const hrefPath = (h) => h.split('#')[0].split('?')[0];
const hrefQuery = (h) => { const q = h.split('#')[0].split('?')[1] || ''; return new URLSearchParams(q); };
const pathOnly = (n) => hrefPath(n);

run('D1', (errs) => {
  [...boards, 'canvas.json'].forEach((f) => { if (/lens/i.test(read(f))) errs.push(f + ' holds "lens"'); });
});

run('D2', (errs) => {
  [...boards, 'canvas.json'].forEach((f) => { if (/beside Daily|side by side/i.test(read(f))) errs.push(f + ' holds "beside Daily" or "side by side"'); });
  [...boards, 'canvas.json'].forEach((f) => { if (/DailyReport/.test(read(f))) errs.push(f + ' holds "DailyReport"'); });
});

run('D3', (errs) => {
  if (fs.existsSync(DIR + 'DailyLens.dc.html')) errs.push('DailyLens.dc.html exists');
  if (!fs.existsSync(DIR + 'DailyHandoff.dc.html')) errs.push('DailyHandoff.dc.html missing');
  if (!fs.existsSync(DIR + 'AgentSession.dc.html')) errs.push('AgentSession.dc.html missing');
});

run('D4 (t1 maxW is a page setting of Ulrich, so it is not checked)', (errs) => {
  const cv = JSON.parse(read('canvas.json'));
  const keys = Object.keys(cv.boards).sort();
  const order = cv.order.slice().sort();
  if (JSON.stringify(keys) !== JSON.stringify(order)) errs.push('boards keys differ from order: ' + keys.filter((k) => !order.includes(k)).concat(order.filter((k) => !keys.includes(k))).join(','));
  keys.forEach((k) => { if (!fs.existsSync(DIR + k)) errs.push(k + ' has no file'); if (/lens/i.test(cv.boards[k].title || '')) errs.push(k + ' title holds lens'); });
  const t = cv.notes.s1.text;
  ['16. One page shows one chat and one composer.', 'Yumi keeps the result card of a chat.', 'A schedule item that an agent creates with the grant waits for no approval.'].forEach((s) => { if (!t.includes(s)) errs.push('s1 lacks "' + s + '"'); });
  const rects = keys.map((k) => ({ k, ...cv.boards[k] }));
  rects.forEach((a, i) => rects.slice(i + 1).forEach((b) => { if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) errs.push('overlap ' + a.k + ' ' + b.k); }));
  const at = (k, x) => { if (!cv.boards[k] || cv.boards[k].x !== x || cv.boards[k].y !== 0) errs.push(k + ' not at x ' + x + ' y 0'); };
  at('Main.dc.html', 0); at('DailyDay.dc.html', 1520); at('SlashStatus.dc.html', 3040);
  if (!cv.boards['AgentSession.dc.html'] || cv.boards['AgentSession.dc.html'].y !== 0) errs.push('AgentSession not in the Daily row');
});

run('D5', (errs) => {
  boards.forEach((f) => {
    let n = 0;
    const editForm = (node) => {
      if (!/data-form="schedule-edit"/.test(node.attrs || '')) return false;
      let ok = true;
      walkTree(node, (x) => {
        if (x.tag === 'textarea') ok = false;
        if (x.tag === 'input' && !/id="\{\{ (?:[\w.]+\.)?form\.(textId|targetId|whenId) \}\}"/.test(x.attrs || '')) ok = false;
      });
      return ok;
    };
    walkTree(templateTree(f), (node) => { if (node.tag === 'form' && !editForm(node)) { let sub = false; walkTree(node, (x) => { if (x.tag === 'button' && /type="submit"/.test(x.attrs)) sub = true; }); if (sub) n++; } });
    if (n > 1) errs.push(f + ' holds ' + n + ' forms with a submit button');
  });
});

run('D6', (errs) => {
  boards.forEach((f) => {
    walkTree(templateTree(f), (node) => {
      if (node.tag === 'aside' || /role="complementary"/.test(node.attrs || '')) walkTree(node, (x) => { if (x.tag === 'form' || x.tag === 'textarea') errs.push(f + ' side region holds ' + x.tag); });
    });
  });
});

const CRUMBS = {
  'MissionChat.dc.html': ['Acme Platform', 'Plan · Passkey sign-in'],
  'Plan.dc.html': ['Acme Platform', 'Plan · Passkey sign-in'],
  'PlanFresh.dc.html': ['Acme Platform', 'Plan · Data export'],
  'PlanResume.dc.html': ['Acme Platform', 'Plan · Data export'],
  'Team.dc.html': ['Acme Platform', 'Team · capacity'],
  'Invite.dc.html': ['Acme Platform', 'Release 2.4 sign-off']
};
const breadcrumbOf = (c) => {
  const navs = find(c, (n) => n.tag === 'nav' && n.attrs['aria-label'] === 'Breadcrumb');
  if (navs.length !== 1) return { err: navs.length + ' breadcrumb nav' };
  const ol = all(navs[0], (n) => n.tag === 'ol')[0];
  if (!ol) return { err: 'no ol' };
  const lis = ol.node.kids.filter((k) => k.tag === 'li');
  return { lis };
};

run('D7', (errs) => {
  CHAT_BOARDS.forEach((f) => {
    const c = mount(f, '');
    const b = breadcrumbOf(c);
    if (b.err) { errs.push(f + ' ' + b.err); return; }
    const want = CRUMBS[f];
    if (b.lis.length !== 2) { errs.push(f + ' has ' + b.lis.length + ' li'); return; }
    if (text(b.lis[0]) !== want[0]) errs.push(f + ' first li "' + text(b.lis[0]) + '"');
    if (text(b.lis[1]) !== want[1]) errs.push(f + ' second li "' + text(b.lis[1]) + '"');
    if (b.lis[1].attrs['aria-current'] !== 'page') errs.push(f + ' last li lacks aria-current');
    if (b.lis[0].attrs['aria-current']) errs.push(f + ' first li has aria-current');
  });
});

const backLinks = (c) => links(c).filter((l) => l.text.startsWith('Back to '));
run('D8', (errs) => {
  CHAT_BOARDS.forEach((f) => {
    let c = mount(f, '?from=SchedulePage.dc.html%23item-1');
    let b = backLinks(c);
    if (b.length !== 1) errs.push(f + ' schedule origin: ' + b.length + ' back links');
    else if (b[0].text !== 'Back to Schedule' || b[0].attrs.href !== 'SchedulePage.dc.html#item-1') errs.push(f + ' schedule origin: "' + b[0].text + '" ' + b[0].attrs.href);
    c = mount(f, '?from=DailyAgents.dc.html');
    b = backLinks(c);
    if (b.length !== 1) errs.push(f + ' agents origin: ' + b.length + ' back links');
    else if (b[0].text !== 'Back to Daily' || b[0].attrs.href !== 'DailyAgents.dc.html') errs.push(f + ' agents origin: "' + b[0].text + '" ' + b[0].attrs.href);
  });
});

run('D9', (errs) => {
  const bad = ['?from=https%3A%2F%2Fexample.org%2F', '?from=javascript%3Aalert(1)', '?from=..%2Fx.dc.html', ''];
  CHAT_BOARDS.forEach((f) => bad.forEach((q) => {
    const b = backLinks(mount(f, q));
    if (b.length !== 1) errs.push(f + ' ' + q + ': ' + b.length + ' back links');
    else if (b[0].text !== 'Back to Daily' || b[0].attrs.href !== 'Main.dc.html') errs.push(f + ' ' + q + ': "' + b[0].text + '" ' + b[0].attrs.href);
  }));
});

const pressedButtons = (c) => find(c, (n) => n.tag === 'button' && n.attrs['aria-pressed'] !== undefined).map((n) => text(n));
const stateSets = (f, opts) => {
  opts = opts || {};
  const out = [{ name: 'default', c: mount(f, '') }];
  const labels = pressedButtons(out[0].c);
  labels.forEach((l) => { const c = mount(f, ''); try { click(c, l); out.push({ name: l, c }); } catch (e) { out.push({ name: l, c, err: e.message }); } });
  if (opts.seeds) opts.seeds.forEach((k) => { const c = mount(f, ''); c.setState(c.seed(k)); out.push({ name: 'seed ' + k, c }); });
  return out;
};

const checkLinks = (f, c, tag, errs, needOrigin) => {
  links(c).forEach((l) => {
    const h = l.attrs.href || '';
    const p = hrefPath(h);
    const nv = l.attrs['data-nav'];
    const isChat = CHAT_BOARDS.includes(p);
    const isSession = p === 'AgentSession.dc.html';
    if ((isChat || isSession) && !nv) errs.push(f + ' ' + tag + ': link "' + l.text + '" to ' + h + ' has no data-nav');
    if (nv === 'chat') {
      const ok = isChat || p === 'Main.dc.html' || (h === '#' && l.attrs['data-board'] === 'none');
      if (!ok) errs.push(f + ' ' + tag + ': chat link "' + l.text + '" has href ' + h);
      if (h === '#' && l.attrs['data-board'] !== 'none') errs.push(f + ' ' + tag + ': chat link "' + l.text + '" with # lacks data-board="none"');
    }
    if (nv === 'session') {
      if (!isSession) errs.push(f + ' ' + tag + ': session link "' + l.text + '" has href ' + h);
      else if (!SESSION_KEYS.includes(hrefQuery(h).get('scenario'))) errs.push(f + ' ' + tag + ': session link "' + l.text + '" scenario ' + hrefQuery(h).get('scenario'));
    }
    if ((nv || isChat || isSession) && !(h === '#' && l.attrs['data-board'] === 'none')) {
      const from = hrefQuery(h).get('from');
      if (!from || !FROM_RE.test(from)) errs.push('[D11] ' + f + ' ' + tag + ': link "' + l.text + '" from "' + from + '"');
      else if (from.split('#')[0] !== f) errs.push('[D11] ' + f + ' ' + tag + ': link "' + l.text + '" from names ' + from);
      else if (from.includes('#')) {
        const id = from.split('#')[1];
        if (!html(mount(f, '')).includes('id="' + id + '"')) errs.push('[D11] ' + f + ' ' + tag + ': anchor ' + id + ' absent in a fresh mount');
      }
    }
  });
};

const D10_BOARDS = ['Main.dc.html', 'DailyHandoff.dc.html', 'DailyAgents.dc.html', 'DailyDay.dc.html', 'SlashStatus.dc.html', 'SlashPlan.dc.html', 'MissionChat.dc.html', 'Team.dc.html', 'Invite.dc.html', 'SlashSchedule.dc.html', 'SchedulePage.dc.html'];
const exists = (f) => fs.existsSync(DIR + f);
const linkErrs = [];
(() => { const errs = []; try {
  D10_BOARDS.forEach((f) => {
    if (!exists(f)) { errs.push(f + ' missing'); return; }
    let seeds;
    if (f === 'DailyAgents.dc.html') { const c = mount(f, ''); seeds = c.scenarioList.map((o) => o.key); }
    stateSets(f, { seeds }).forEach((s) => { if (s.err) errs.push(f + ' ' + s.name + ': ' + s.err); else checkLinks(f, s.c, s.name, errs); });
  });
  } catch (e) { errs.push('THROW ' + e.message); }
  errs.forEach((e) => linkErrs.push(e));
})();
record('D10', linkErrs.filter((e) => !e.startsWith('[D11]')));
record('D11', linkErrs.filter((e) => e.startsWith('[D11]')).map((e) => e.slice(6)));

run('D12', (errs) => {
  const c = mount('DailyHandoff.dc.html', '');
  const h = html(c);
  if (!h.includes('id="card-h0"')) errs.push('no id card-h0');
  const l0 = links(c).filter((l) => l.text === 'Open the chat');
  const seedLink = l0.find((l) => l.attrs.href === 'PlanResume.dc.html?from=DailyHandoff.dc.html%23card-h0' && l.attrs['data-nav'] === 'chat');
  if (!seedLink) errs.push('seed result card lacks the link "Open the chat" with the PlanResume href: ' + JSON.stringify(l0.map((l) => l.attrs)));
  const before = links(c).filter((l) => l.text === 'Open the chat').length;
  click(c, '@Worker V3 build what blocks LB2?');
  click(c, 'Send');
  const cards = find(c, (n) => n.tag === 'section' && n.attrs['aria-label'] === 'Result');
  const last = cards[cards.length - 1];
  const ll = all(last, (n) => n.tag === 'a' && text(n) === 'Open the chat')[0];
  if (!ll) errs.push('new result card lacks "Open the chat"');
  else if (ll.node.attrs.href !== '#' || ll.node.attrs['data-board'] !== 'none') errs.push('new result card link href ' + ll.node.attrs.href + ' data-board ' + ll.node.attrs['data-board']);
  if (links(c).filter((l) => l.text === 'Open the chat').length <= before) errs.push('link count did not grow');
});

const CARD_KINDS = new Set();
const checkResultCards = (c, tag, errs) => {
  find(c, (n) => n.tag === 'section' && n.attrs['aria-label'] === 'Result').forEach((card) => {
    const t = text(card);
    const sess = all(card, (n) => n.tag === 'a' && text(n) === 'Open the session').length;
    const chat = all(card, (n) => n.tag === 'a' && text(n) === 'Open the chat').length;
    const agentPage = all(card, (n) => n.tag === 'a' && text(n) === 'Open the agent page').length;
    if (/Not started · /.test(t)) {
      CARD_KINDS.add('notstarted');
      if (sess) errs.push(tag + ': Not started card holds a session link');
      if (!agentPage) errs.push(tag + ': Not started card lacks "Open the agent page"');
    } else if (chat) {
      CARD_KINDS.add('chat');
      if (chat !== 1 || sess) errs.push(tag + ': chat result card links');
    } else {
      CARD_KINDS.add(/Stopped · /.test(t) ? 'stopped' : /Failed · /.test(t) ? 'failed' : 'result');
      if (sess !== 1) errs.push(tag + ': session result card holds ' + sess + ' "Open the session" links: ' + t.slice(0, 80));
    }
  });
};
const sessionHref = (c, label, within) => { const a = all(dom(c), (n) => n.tag === 'a' && text(n) === label); return a.map((x) => x.node.attrs.href); };

run('D13', (errs) => {
  const f = 'DailyAgents.dc.html';
  const keys = mount(f, '').scenarioList.map((o) => o.key);
  keys.forEach((key) => {
    const c = mount(f, '');
    c.setState(c.seed(key));
    checkResultCards(c, key + ' seed', errs);
    checkLinks(f, c, key + ' seed', errs);
    const done = new Set();
    const step = (tag) => { checkResultCards(c, key + ' after ' + tag, errs); checkLinks(f, c, key + ' after ' + tag, errs); };
    if (key === 'call') {
      click(c, 'Approve', 'Approval');
      step('Approve');
    }
    if (key === 'three') {
      click(c, '■');
      step('■');
    }
    for (let round = 0; round < 12; round++) {
      const ctl = c.renderVals().controls.find((k) => !done.has(k.label));
      if (!ctl) break;
      done.add(ctl.label);
      ctl.fn(); flush();
      step(ctl.label);
      if (key === 'refused' && ctl.label === 'Refused configuration') {
        type(c, '@re');
        c.renderVals().picker.groups.flatMap((g) => g.rows).find((r) => r.label === 'Reviewer · re@1').pick(); flush();
        send(c, 'check the criterion');
        step('a handoff after the refusal');
      }
      if (key === 'call' && ctl.label === 'Result arrives') {
        const re = sessionHref(c, 'Open the session');
        if (!re.some((h) => /scenario=chain/.test(h))) errs.push('call: no result link with scenario=chain: ' + re.join(' | '));
        const eng = sessionHref(c, 'Open Engineer · swe@1');
        if (!eng.some((h) => /scenario=caller/.test(h))) errs.push('call: no link "Open Engineer · swe@1" with scenario=caller: ' + eng.join(' | '));
      }
    }
    if (key === 'call' && !done.has('Result arrives')) errs.push('call: control "Result arrives" never offered');
  });
  ['notstarted', 'stopped', 'failed', 'result'].forEach((k) => { if (!CARD_KINDS.has(k)) errs.push('no card of the kind ' + k + ' was reached'); });
});

run('D14', (errs) => {
  const c = mount('DailyAgents.dc.html', '');
  c.setState(c.seed('popover'));
  click(c, 'Compaction failed');
  const pop = find(c, (n) => n.tag === 'section' && text(n).includes('Compaction failed at'))[0];
  if (!pop) { errs.push('no popover with "Compaction failed at"'); return; }
  const t = text(pop);
  if (!t.includes('compacts by itself near')) errs.push('popover lacks the automatic compaction line');
  const a = all(pop, (n) => n.tag === 'a' && text(n) === 'Open the session')[0];
  if (!a) errs.push('popover lacks the link "Open the session"');
  else if (!/scenario=called/.test(a.node.attrs.href)) errs.push('popover link href ' + a.node.attrs.href);
});

run('D15', (errs) => {
  const c = mount('MissionChat.dc.html', '');
  click(c, 'Jeremy calls an agent (planned)');
  click(c, 'Send');
  click(c, 'Approve', 'Jeremy asks to hand off to Reviewer · re@1');
  click(c, 'Preview: the result arrives');
  const card = find(c, (n) => n.tag === 'section' && n.attrs['aria-label'] === 'Result')[0];
  if (!card) { errs.push('no result card'); return; }
  const a = all(card, (n) => n.tag === 'a' && text(n) === 'Open the session')[0];
  if (!a) errs.push('result card lacks the link "Open the session"');
  else if (a.node.attrs.href !== 'AgentSession.dc.html?scenario=feature&from=MissionChat.dc.html') errs.push('result link href ' + a.node.attrs.href);
  const asides = find(c, (n) => n.tag === 'aside').map((n) => n.attrs['aria-label']);
  if (asides.some((l) => l !== 'Needs you in this feature') || !asides.length) errs.push('asides: ' + asides.join('|'));
});

const AS = 'AgentSession.dc.html';
const KEYS_B5 = {
  called: ['Daily', 'Reviewer · re@1'],
  yumi: ['Daily', 'Reviewer · re@1'],
  caller: ['Daily', 'Engineer · swe@1'],
  chain: ['Daily', 'Engineer · swe@1', 'Reviewer · re@1'],
  feature: ['Acme Platform', 'Plan · Passkey sign-in', 'Reviewer · re@1'],
  stopped: ['Daily', 'Reviewer · re@1'],
  failed: ['Daily', 'Engineer · swe@1']
};
run('D16', (errs) => {
  Object.keys(KEYS_B5).forEach((k) => {
    const c = mount(AS, '?scenario=' + k);
    const b = breadcrumbOf(c);
    if (b.err) { errs.push(k + ' ' + b.err); return; }
    const got = b.lis.map(text);
    if (JSON.stringify(got) !== JSON.stringify(KEYS_B5[k])) errs.push(k + ' crumbs ' + got.join(' › '));
    if (b.lis[b.lis.length - 1].attrs['aria-current'] !== 'page') errs.push(k + ' last li lacks aria-current');
    if (!!c.renderVals().railPlan !== (k === 'feature')) errs.push(k + ' railPlan ' + c.renderVals().railPlan);
  });
  const c0 = mount(AS, '');
  if (breadcrumbOf(c0).lis.map(text).join(' › ') !== 'Daily › Reviewer · re@1') errs.push('no query does not show called');
  const feat = mount(AS, '?scenario=feature');
  const crumbLinks = all(dom(feat), (n) => n.tag === 'nav' && n.attrs['aria-label'] === 'Breadcrumb').flatMap((nv) => all(nv.node, (n) => n.tag === 'a').map((x) => x.node));
  if (!crumbLinks.some((a) => a.attrs.href === 'MissionChat.dc.html')) errs.push('feature crumb does not link MissionChat.dc.html');
  crumbLinks.forEach((a) => { if (/from=/.test(a.attrs.href) || a.attrs['data-nav']) errs.push('crumb link carries from or data-nav'); });
  const chain = mount(AS, '?scenario=chain');
  const cl = all(dom(chain), (n) => n.tag === 'nav' && n.attrs['aria-label'] === 'Breadcrumb').flatMap((nv) => all(nv.node, (n) => n.tag === 'a').map((x) => x.node));
  if (!cl.some((a) => a.attrs.href === 'Main.dc.html') || !cl.some((a) => a.attrs.href === 'AgentSession.dc.html?scenario=caller')) errs.push('chain crumbs lack the Main and caller links');
});

run('D17', (errs) => {
  Object.keys(KEYS_B5).forEach((k) => {
    const c = mount(AS, '?scenario=' + k);
    const t = text(dom(c));
    if (/\b[a-z]+(--|\.)[a-z_]+(--|\.)[a-z_]+\b/.test(t)) errs.push(k + ' operation name: ' + t.match(/\b[a-z]+(--|\.)[a-z_]+(--|\.)[a-z_]+\b/)[0]);
    if (t.includes('{"')) errs.push(k + ' holds JSON');
    if (/mission/i.test(t)) errs.push(k + ' holds "mission"');
    if (/\bclaim/i.test(t)) errs.push(k + ' holds "claim"');
    if (/\blens\b/i.test(t)) errs.push(k + ' holds "lens"');
    if (/Completed/.test(t)) errs.push(k + ' holds "Completed"');
  });
  if (!text(dom(mount(AS, '?scenario=caller'))).includes('Asked to hand off to Reviewer · re@1')) errs.push('caller lacks "Asked to hand off to Reviewer · re@1"');
  if (!text(dom(mount(AS, '?scenario=chain'))).includes('Request from Engineer · swe@1 · Approved · 16:11')) errs.push('chain lacks the request line');
});

run('D18', (errs) => {
  let c = mount(AS, '?scenario=caller');
  const cards = find(c, (n) => n.tag === 'section' && n.attrs['aria-label'] === 'Approval');
  if (cards.length !== 1) { errs.push(cards.length + ' approval cards'); return; }
  const btn = (card, label) => all(card, (n) => n.tag === 'button' && text(n) === label).length;
  if (btn(cards[0], 'Approve') !== 1 || btn(cards[0], 'Reject') !== 1) errs.push('approval card lacks Approve or Reject');
  const href = global.location.href;
  click(c, 'Approve');
  const tt = all(dom(c), (n) => n.kids.length > 0 && /^Approved · \d{1,2}:\d{2}$/.test(text(n)) && n.kids.every((k) => k.text !== undefined));
  if (tt.length < 1) errs.push('no receipt element "Approved · <time>"');
  const still = find(c, (n) => n.tag === 'button' && /^(Approve|Reject)$/.test(text(n)));
  if (still.length) errs.push('Approve or Reject still shown');
  if (global.location.href !== href) errs.push('location.href changed');
  c = mount(AS, '?scenario=caller');
  click(c, 'Decided in Daily');
  const rec = all(dom(c), (n) => n.kids.length > 0 && text(n) === 'Approved · 16:11' && n.kids.every((k) => k.text !== undefined));
  const place = all(dom(c), (n) => n.kids.length > 0 && text(n) === 'Decided in Daily.' && n.kids.every((k) => k.text !== undefined));
  if (!rec.length) errs.push('no receipt "Approved · 16:11"');
  if (!place.length) errs.push('no separate line "Decided in Daily."');
  if (rec.length && place.length && rec[0].node === place[0].node) errs.push('place in the receipt element');
});

run('D19', (errs) => {
  const c = mount(AS, '?scenario=called');
  const forms = find(c, (n) => n.tag === 'form');
  if (forms.length !== 1) { errs.push(forms.length + ' forms'); return; }
  const input = all(forms[0], (n) => n.tag === 'input')[0];
  const label = find(c, (n) => n.tag === 'label' && n.attrs.for === (input && input.node.attrs.id))[0];
  if (!input || !label || text(label) !== 'Message Reviewer · re@1') errs.push('input label ' + (label ? text(label) : 'missing'));
  const bubbles = () => find(c, (n) => n.attrs['data-bubble'] !== undefined).length;
  const n0 = bubbles();
  send(c, '/status');
  const st = find(c, (n) => n.attrs.role === 'status' && text(n).includes('Commands run in the Daily composer.'));
  if (!st.length) errs.push('no role=status "Commands run in the Daily composer."');
  if (bubbles() !== n0) errs.push('bubble count changed after /status');
  send(c, 'Check rows 12 to 40');
  if (bubbles() !== n0 + 1) errs.push('no new bubble');
  if (!find(c, (n) => n.attrs['data-bubble'] !== undefined && text(n).includes('Check rows 12 to 40')).length) errs.push('bubble lacks the text');
  const chip = find(c, (n) => n.attrs.id === 'sessionchip')[0];
  if (!chip || !text(chip).includes('works')) errs.push('chip text lacks "works": ' + (chip ? text(chip) : 'no chip'));
  const stops = find(c, (n) => n.tag === 'button' && text(n) === 'Stop');
  if (stops.length !== 1) errs.push(stops.length + ' Stop controls');
  if (text(dom(c)).includes('■')) errs.push('page holds ■');
  if (!find(c, (n) => n.tag === 'form').some((f) => all(f, (n) => n.tag === 'button' && text(n) === 'Stop').length)) errs.push('Stop is not in the composer');
  if (chip && chip.on.Click) chip.on.Click({ currentTarget: null, target: {} });
  click(c, 'Answer arrives');
  const idle = all(dom(c), (n) => n.kids.length > 0 && n.kids.every((k) => k.text !== undefined) && /^Idle · last answer /.test(text(n)));
  if (!idle.length) errs.push('no state line "Idle · last answer " after Answer arrives');
});

run('D20', (errs) => {
  const c = mount('Main.dc.html', '', '#needs-b1');
  const row = find(c, (n) => n.attrs.id === 'needs-b1')[0];
  if (!row) { errs.push('no id needs-b1'); return; }
  const b = all(row, (n) => n.tag === 'button' && n.attrs['aria-expanded'] !== undefined)[0];
  if (!b || b.node.attrs['aria-expanded'] !== 'true') errs.push('row button aria-expanded ' + (b ? b.node.attrs['aria-expanded'] : 'no button'));
});

const failed = results.filter((r) => r.errs.length);
console.log(failed.length ? failed.length + ' of ' + results.length + ' checks fail' : 'all ' + results.length + ' checks pass');
process.exit(failed.length ? 1 : 0);
