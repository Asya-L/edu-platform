"""Build pupil pages and encrypted teacher packs from private authoring JSON.

Inputs and the content key must stay outside the public repository. Public templates contain no answers. No database writes are performed here.
"""
import argparse
import copy
import hashlib
import html
import json
from pathlib import Path
import re
import subprocess
from string import Template
from tempfile import TemporaryDirectory

if __package__:
    from .lesson_source import COURSES, ID, assets, discover
    from .build_homework import Parser, clean
else:
    from lesson_source import COURSES, ID, assets, discover
    from build_homework import Parser, clean

ROOT = Path(__file__).resolve().parents[1]
TASK_GROUPS = (('practice', 'П', 'Классная работа'), ('homework', 'Д', 'Домашнее задание'))


def template(name, **values):
    source = (ROOT / 'scripts/templates' / (name + '.html')).read_text()
    return Template(source).substitute(values)


def page_html(page, title, body, extra=''):
    version = hashlib.sha256((ROOT / 'assets/auth.js').read_bytes()).hexdigest()[:12]
    return template('page', page=json.dumps(page), title=html.escape(title),
                    auth_version=version, body=body, extra=extra)


def shell(page, title, body, client=None):
    geometry = re.match(r'^(?:quiz-)?(?:g\d|mg\d|ws\d|wsmg\d)', page)
    content = template('lesson', content=body, geometry='on' if geometry else '',
                       algebra='' if geometry else 'on')
    extra = ''
    if client:
        extra = (f'<link rel="stylesheet" href="assets/{client}.css">\n'
                 f'<script defer src="assets/{client}.js"></script>')
    return page_html(page, title, content, extra)


def citation(d):
    pages = d.get('source', {}).get('printedPages')
    return html.escape(d['book']) + (' · стр. ' + html.escape(pages) if pages else '')


def meta(d):
    return '<p class="source">' + citation(d) + '</p>'


def how_many(n):
    form = 'вопросов' if 11 <= n % 100 <= 14 else {1: 'вопрос', 2: 'вопроса', 3: 'вопроса', 4: 'вопроса'}.get(n % 10, 'вопросов')
    return f'{n} {form}'


def teacher_solutions(d):
    sections = [
        f'<section class="teacher-block" data-teacher-check="TEACHER-ONLY-{d["id"]}-CONTENT">',
        '<h2>Материалы учителя</h2>', d['teacherNotesHtml'],
    ]
    for key, prefix, label in TASK_GROUPS:
        sections.append(f'<h3>{label}: решения</h3>')
        for i, task in enumerate(d[key], 1):
            sections.append(
                f'<div class="worked"><b>{prefix}{i}</b><div>{task["promptHtml"]}</div>'
                f'<div class="solution">{task["solutionHtml"]}</div></div>'
            )
    for variant, quiz in zip(('В классе', 'Домой'), d['quizzes']):
        sections.append(f'<h3>Самопроверка · {variant}: разбор</h3>')
        for i, q in enumerate(quiz, 1):
            if 'options' in q:
                answer = q['options']['abcd'.index(q['answer'])]
            else:
                answer = html.escape(q['answer'].replace('|', ' или '))
            sections.append(
                f'<p><b>{i}.</b> {q["promptHtml"]}<br><b>Ответ:</b> {answer}</p>{q["explanationHtml"]}'
            )
    sections.append('<h3>Заметки к слайдам</h3>')
    for i, slide in enumerate(d['slides'], 1):
        sections.append(f'<p><b>{i}. {html.escape(slide["title"])}</b> — {html.escape(slide["notes"])}</p>')
    return ''.join(sections) + '</section>'


def lesson(d, teacher=False):
    sid, ws = assets(d)
    examples = ''.join(
        f'<article class="worked"><h3>{html.escape(e["title"])}</h3>{e["problemHtml"]}'
        f'<div class="solution">{e["solutionHtml"]}</div></article>'
        for e in d['examples']
    )
    practice = ''.join(
        f'<article class="practice-task"><b>П{i}.</b> {task["promptHtml"]}</article>'
        for i, task in enumerate(d['practice'], 1)
    )
    homework = ''.join(
        f'<div class="task practice-task"><span class="task-no">Д{i}.</span> {task["promptHtml"]}</div>'
        for i, task in enumerate(d['homework'], 1)
    )
    total = len(d['homework'])
    previous = f'<a href="{d["previousId"]}.html">← Предыдущий урок</a>' if d.get('previousId') else ''
    return template(
        'notes', lesson=d['id'], title=html.escape(d['title']), kicker=html.escape(d['kicker']),
        source=meta(d), duration=d['durationMinutes'], slides=sid, sheet=ws, index_page=d['indexPage'],
        goals=''.join(f'<li>{html.escape(g)}</li>' for g in d['goals']),
        prerequisites=html.escape('; '.join(item.rstrip('.; ') for item in d['prerequisites'])),
        theory=d['theoryHtml'], examples=examples, practice=practice, homework=homework,
        task_range='Д1' if total == 1 else f'Д1–Д{total}', previous=previous,
        teacher=teacher_solutions(d) if teacher else '',
    )


def quiz_question(n, question):
    if 'options' in question:
        choices = ''.join(
            f'<label><input type="radio" name="q{n}" value="{letter}"><span>{label}</span></label>'
            for letter, label in zip('abcd', question['options'])
        )
        control = f'<div class="qz-opts">{choices}</div>'
    else:
        control = f'<input type="text" name="q{n}" autocomplete="off" aria-label="Ответ на вопрос {n}">'
    return (f'<div class="qz-q" data-q="{n}"><div class="qz-n">Вопрос {n}</div>'
            f'<div class="qz-t">{question["promptHtml"]}</div>{control}<div class="qz-res" hidden></div></div>')


def quiz(d, variant):
    book = COURSES[ID.fullmatch(d['id'])[1]][1]
    title = d['title'] + ' · самопроверка ' + ('в классе' if variant == 0 else 'домой')
    questions = [quiz_question(n, q) for n, q in enumerate(d['quizzes'][variant], 1)]
    body = template('quiz', index_page=d['indexPage'], book=book, count=how_many(len(questions)),
                    lesson=d['id'], topic=html.escape(d['title']), kicker=html.escape(d['kicker']),
                    title=html.escape(title), questions='\n'.join(questions))
    return shell('quiz-' + d['id'] + 'ab'[variant], title, body, 'quiz')


def worksheet(d, teacher=False):
    sid, ws = assets(d)
    tasks = []
    for i, task in enumerate(d['practice'], 1):
        key = ''
        if teacher and task.get('answer'):
            key = '<span class="teacher ans" hidden>' + html.escape(str(task['answer'])) + '</span>'
        tasks.append(
            f'<section class="worksheet-task"><b>П{i}.</b> {task["promptHtml"]}{key}'
            '<div class="lines"><div></div><div></div><div></div></div></section>'
        )
    notes = ''
    if teacher:
        notes = teacher_solutions(d) + f'<a class="pill" href="files/{ws}-teacher.pdf">Решения в PDF для учителя</a>'
    return template(
        'worksheet', title=html.escape(d['title']), source=meta(d), lesson=d['id'], slides=sid,
        sheet=ws, tasks=''.join(tasks), teacher=notes,
        styles='<link rel="stylesheet" href="assets/worksheet.css">' if teacher else '',
        marker=f' data-worksheet="{ws}"' if teacher else '',
    )


def slides(d):
    sid, _ = assets(d)
    count = len(d['slides'])
    frames = ''.join(
        f'<section class="slide"><div class="in"><div class="k">{html.escape(d["kicker"])} · {i}/{count}</div>'
        f'<h2 class="h">{html.escape(s["title"])}</h2><div class="slide-body">{s["bodyHtml"]}</div></div>'
        f'<div class="foot"><span>{html.escape(d["subject"])}</span><span>{i} / {count}</span></div></section>'
        for i, s in enumerate(d['slides'], 1)
    )
    body = template('slides', lesson=d['id'], frames=frames)
    return page_html(sid, 'Презентация · ' + d['title'], body, template('slides-head'))


def print_sheet(d, teacher=False):
    pages = []
    title = html.escape(d['title'])
    for key, prefix, label in (TASK_GROUPS if teacher else TASK_GROUPS[:1]):
        tasks = d[key]
        for start in range(0, len(tasks), 2):
            page = [f'<section class="page"><h1>{title}</h1>']
            if teacher:
                page.append(f'<p>Учитель: решения · {label}</p>')
            else:
                page.append(f'<p>Рабочий лист · {html.escape(d["kicker"])}</p>')
                page.append('<p>Имя: _____________________ Дата: ______________</p>')
            for i, task in enumerate(tasks[start:start+2], start+1):
                space = '<hr>' + task['solutionHtml'] if teacher else '<div class="space"></div>'
                number = f'{prefix}{i}' if teacher else f'{prefix}{i}.'
                page.append(f'<div class="task"><h2>{number}</h2>{task["promptHtml"]}{space}</div>')
            if not teacher:
                page.append(meta(d))
            pages.append(''.join(page) + '</section>')
    return template('print', title=title, pages=''.join(pages))


def journal_text(d):
    lines = []
    for n, task in enumerate(d['homework'], 1):
        content = task.get('journalText')
        if not content:
            parser = Parser()
            parser.feed(task['promptHtml'])
            for node in parser.root.walk():
                if node.tag in ('svg', 'img', 'table'):
                    raise ValueError(f"{d['id']} Д{n} — добавьте journalText для рисунка или таблицы")
                if node.tag == 'sub':
                    node.children = ['_(', *node.children, ')']
            content = clean(parser.root.text())
        if not content.strip():
            raise ValueError(f"{d['id']} Д{n} — пустое задание в журнале")
        lines.append(f'Д{n}. ' + content)
    return '\n\n'.join(lines)


def describe(d):
    prefix, number = ID.fullmatch(d['id']).groups()
    slide, ws = assets(d)
    section = re.search(r'§\s*(\d+)', d['kicker'])
    label = '§ ' + section[1] + ' ' if section else 'Урок ' + number + ' · '
    return dict(id=d['id'], title=d['title'], group=COURSES[prefix][1], subject=d['subject'],
                course=d['indexPage'][:-5], previous=d['previousId'], slide=slide, ws=ws,
                count=len(d['slides']), kicker=d['kicker'], number=number, topic=label + d['title'],
                source=d['book'] + ' · ' + d['kicker'], homework=journal_text(d))


def write_pages(d, site, private):
    key = d['id']
    sid, ws = assets(d)
    title = 'Рабочий лист · ' + d['title']
    pages = {
        key: shell(key, d['title'], lesson(d)),
        sid: slides(d),
        ws: shell(ws, title, worksheet(d), 'worksheet'),
        'quiz-' + key + 'a': quiz(d, 0),
        'quiz-' + key + 'b': quiz(d, 1)
    }
    for name, body in pages.items():
        if re.search(r'TEACHER-ONLY-|teacherNotesHtml|explanationHtml|data-key=|class="teacher ans"', body):
            raise ValueError(f'{name} — служебная разметка в материале для ученика')
        (site / (name + '.html')).write_text(body, encoding='utf-8')
    for teacher, role in [(False, 'student'), (True, 'teacher')]:
        (private / (ws + '-' + role + '.print.html')).write_text(print_sheet(d, teacher), encoding='utf-8')
    protected = {}
    for page, heading, content in [(key, d['title'], lesson(d, True)), (ws, title, worksheet(d, True))]:
        protected[page] = dict(title=heading, html='<link rel="stylesheet" href="assets/lesson-pack.css?v=20261117-1">' + content)
    backup = copy.deepcopy(d)
    backup.get('source', {}).pop('path', None)
    protected['sources/' + key] = backup
    return protected


def build(lessons, output, key_file=None, node='node'):
    """Only expose the new directory after every render and integration step succeeds."""
    catalog = [describe(d) for d in lessons]
    output = output.resolve()
    if output.exists():
        raise ValueError(f'Папка уже существует, выберите новое имя для сборки: {output}')
    if ROOT in output.parents and (ROOT / '.private-lessons') not in output.parents:
        raise ValueError('Внутри репозитория сохраняйте сборки в .private-lessons, чтобы ответы не попали на сайт')
    if key_file and not key_file.is_file():
        raise ValueError('Файл ключа не найден')
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix='.lesson-', dir=output.parent) as temp:
        stage = Path(temp)
        site, private = stage / 'site', stage / 'private'
        site.mkdir()
        private.mkdir(mode=0o700)
        protected = {}
        rows = []
        for d in lessons:
            protected.update(write_pages(d, site, private))
            for variant, questions in zip('ab', d['quizzes']):
                for n, q in enumerate(questions, 1):
                    rows.append(dict(quiz=f'quiz-{d["id"]}{variant}', q=n, answer=q['answer']))
        (private / 'quiz-rows.json').write_text(json.dumps(rows, ensure_ascii=False, indent=2))
        command = [node, str(ROOT / 'scripts/render_lesson_pack.js'), str(stage)]
        if key_file:
            command.append(str(key_file.resolve()))
        subprocess.run(command, input=json.dumps(dict(packs=catalog, protected=protected), ensure_ascii=False),
                       text=True, encoding='utf-8', check=True)
        stage.rename(output)
    return output


def main():
    parser = argparse.ArgumentParser(description='Сборка уроков математики в отдельной папке.')
    parser.add_argument('--input-dir', type=Path, required=True, help='Папка с JSON уроков')
    parser.add_argument('--lessons', nargs='+', help='Собрать только указанные уроки, например a21 g22')
    parser.add_argument('--check', action='store_true', help='Проверить структуру без создания файлов')
    parser.add_argument('--output', type=Path, help='Новая папка сборки')
    parser.add_argument('--key-file', type=Path, help='Ключ учителя для выпуска. По умолчанию создаётся пробная сборка')
    parser.add_argument('--node', default='node')
    options = parser.parse_args()
    try:
        lessons = discover(options.input_dir, options.lessons)
        for d in lessons:
            item = describe(d)
            print(f"{d['id']} · {d['title']} · слайдов {item['count']} · "
                  f"задач {len(d['practice'])} + {len(d['homework'])} · тесты "
                  f"{len(d['quizzes'][0])} + {len(d['quizzes'][1])}", flush=True)
        if options.check:
            return
        if not options.output:
            parser.error('Для сборки укажите --output НОВАЯ_ПАПКА')
        result = build(lessons, options.output, options.key_file, options.node)
        print('Сборка готова' if options.key_file else 'Пробная сборка с временным ключом. Не публикуйте её.')
        print('Открыть локально —', result / 'private/preview/index.html')
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        parser.exit(1, f'Сборка остановлена. {error}\n')


if __name__ == '__main__':
    main()
