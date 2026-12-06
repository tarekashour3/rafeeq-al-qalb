# -*- coding: utf-8 -*-
"""يحوّل ملف محتوى «باب التوبة» (Markdown) إلى data/tawba.json الذي تقرأه tawba.html.
لا يغيّر أي نص: الحذف الوحيد هو ملحق التحقق الداخلي، والتحويل كله علامات تنسيق.
الاستخدام: python3 docs/build-tawba.py /downloads/qism-tawba-content.md"""
import json, re, sys, html

SRC = sys.argv[1] if len(sys.argv) > 1 else '/downloads/qism-tawba-content.md'
raw = open(SRC, encoding='utf-8').read()

# 1) اقطع ملحق التحقق الداخلي: لا يُنشر في الصفحة
cut = raw.find('## ملحق التحقق')
assert cut > 0, 'appendix marker not found'
body = raw[:cut]
lines = body.split('\n')

def inline(t):
    t = html.escape(t, quote=False)
    t = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', t)
    t = re.sub(r'\*(.+?)\*', r'<span class="src" style="display:inline">\1</span>', t)
    return t

def plain_ref(s):
    s = s.strip()
    s = re.sub(r'^\*\(|\)\*$', '', s)
    s = s.strip().strip('*').strip()
    if s.startswith('(') and s.endswith(')'):
        s = s[1:-1]
    return s.strip()

# 2) قسّم على العناوين من المستوى الثاني
sections, cur = [], None
for ln in lines:
    m = re.match(r'^##\s+(.+?)\s*$', ln)
    if m:
        cur = {'title': m.group(1), 'lines': []}
        sections.append(cur)
    elif cur is not None:
        cur['lines'].append(ln)

out = {'title': 'باب التوبة', 'sections': []}

def parse_items(block_lines):
    """يفصل عناصر «**١. عنوان**» ثم اقتباس ثم تعليق."""
    items, cur = [], None
    for ln in block_lines:
        s = ln.strip()
        m = re.match(r'^\*\*([٠-٩0-9]+)\.\s*(.+?)\*\*$', s)
        if m:
            cur = {'n': m.group(1), 'head': m.group(2), 'quote': [], 'ref': '', 'notes': []}
            items.append(cur)
            continue
        if cur is None:
            continue
        if s.startswith('>'):
            q = s[1:].strip()
            if not q:
                continue
            if q.startswith('*(') or (q.startswith('*') and q.endswith('*') and '(' in q):
                cur['ref'] = plain_ref(q)
            else:
                cur['quote'].append(plain_ref(q) if q.startswith('«') and q.endswith('»') else q)
            continue
        if s == '---' or not s:
            continue
        cur['notes'].append(s)
    for it in items:
        it['notes'] = ' '.join(it['notes'])
        it['quote'] = [x for x in it['quote']]
    return items

for sec in sections:
    t = sec['title']
    L = sec['lines']
    if t.startswith('مقدمة'):
        blocks = []
        for ln in L:
            s = ln.strip()
            if not s or s == '---':
                continue
            blocks.append({'type': 'p', 'html': inline(s)})
        out['sections'].append({'id': 'intro', 'kind': 'prose', 'title': t, 'blocks': blocks})
        continue
    if 'آيات' in t:
        items = parse_items(L)
        out['sections'].append({'id': 'ayat', 'kind': 'verses', 'title': t, 'items': items})
        continue
    if 'أحاديث' in t:
        items = parse_items(L)
        out['sections'].append({'id': 'ahadith', 'kind': 'hadiths', 'title': t, 'items': items})
        continue
    if 'الاستغفار' in t:
        sub, cur = [], None
        for ln in L:
            s = ln.strip()
            m = re.match(r'^###\s+(.+?)\s*$', s)
            if m:
                cur = {'title': m.group(1), 'lines': []}
                sub.append(cur)
            elif cur is not None:
                cur['lines'].append(ln)
        sec_out = {'id': 'istighfar', 'kind': 'istighfar', 'title': t, 'lead': '', 'forms': [],
                   'table': {'head': [], 'rows': []}, 'fruits': {'quote': [], 'ref': '', 'notes': ''}}
        for sp in sub:
            tt = sp['title']
            if 'الصيغ' in tt:
                sec_out['forms'] = parse_items(sp['lines'])
            elif 'أعداده' in tt:
                rows = []
                for ln in sp['lines']:
                    s = ln.strip()
                    if not s.startswith('|'):
                        continue
                    cells = [c.strip() for c in s.strip('|').split('|')]
                    if all(re.match(r'^:?-{2,}:?$', c) for c in cells):
                        continue
                    if not sec_out['table']['head']:
                        sec_out['table']['head'] = cells
                    else:
                        rows.append(cells)
                sec_out['table']['rows'] = rows
            elif 'ثمرات' in tt:
                f = sec_out['fruits']
                notes = []
                for ln in sp['lines']:
                    s = ln.strip()
                    if not s:
                        continue
                    if s.startswith('>'):
                        q = s[1:].strip()
                        if not q:
                            continue
                        if q.startswith('*('):
                            f['ref'] = plain_ref(q)
                        else:
                            f['quote'].append(q)
                    else:
                        notes.append(s)
                f['notes'] = ' '.join(notes)
        # تمهيد القسم: ما قبل أول عنوان فرعي
        pre = []
        for ln in L:
            if re.match(r'^###', ln.strip()):
                break
            s = ln.strip()
            if s and s != '---':
                pre.append(s)
        sec_out['lead'] = ' '.join(pre)
        out['sections'].append(sec_out)
        continue
    if 'خطوات' in t:
        subs, cur, note = [], None, ''
        for ln in L:
            s = ln.strip()
            m = re.match(r'^###\s+(.+?)\s*$', s)
            if m:
                cur = {'title': m.group(1), 'blocks': []}
                subs.append(cur)
                continue
            if cur is None:
                if s.startswith('*') and s.endswith('*'):
                    note = plain_ref(s)
                continue
            if not s or s == '---':
                continue
            if s.startswith('- '):
                item = s[2:].strip()
                if cur['blocks'] and cur['blocks'][-1]['type'] == 'ul':
                    cur['blocks'][-1]['items'].append(inline(item))
                else:
                    cur['blocks'].append({'type': 'ul', 'items': [inline(item)]})
            else:
                if cur['blocks'] and cur['blocks'][-1]['type'] == 'p':
                    cur['blocks'][-1]['html'] += ' ' + inline(s)
                else:
                    cur['blocks'].append({'type': 'p', 'html': inline(s)})
        out['sections'].append({'id': 'steps', 'kind': 'steps', 'title': t, 'note': note, 'subs': subs})
        continue
    if 'أخطاء' in t:
        items, cur = [], None
        for ln in L:
            s = ln.strip()
            if not s or s == '---':
                continue
            m = re.match(r'^\*\*([٠-٩0-9]+)\.\s*(.+?)\*\*\s*(.*)$', s)
            if m:
                cur = {'n': m.group(1), 'head': m.group(2), 'body': inline(m.group(3)) if m.group(3) else ''}
                items.append(cur)
            elif cur is not None:
                cur['body'] = (cur['body'] + ' ' + inline(s)).strip()
        out['sections'].append({'id': 'mistakes', 'kind': 'mistakes', 'title': t, 'items': items})
        continue
    raise SystemExit('unhandled section: ' + t)

json.dump(out, open('data/tawba.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('sections:', [(s['id'], len(s.get('items', s.get('subs', s.get('forms', [])))) ) for s in out['sections']])
