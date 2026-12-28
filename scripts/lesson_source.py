"""Read the existing private lesson JSON format and validate a whole batch up front."""
import json
from pathlib import Path
import re

COURSES = {
    'a': ('algebra.html', 'Алгебра · Алимов'),
    'ma': ('algebra-m.html', 'Алгебра · Мерзляк'),
    'g': ('geometry.html', 'Геометрия · Атанасян'),
    'mg': ('geometry-m.html', 'Геометрия · Мерзляк'),
}
ID = re.compile(r'(ma|mg|a|g)([1-9][0-9]?)')


def assets(data):
    key = data['id']
    suffix = key[1:] if key.startswith('g') else key
    return 's' + suffix, 'ws' + suffix


def text(value, field):
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f'{field} — нужен непустой текст')
    return value


def sequence(items, field):
    if not isinstance(items, list) or not items:
        raise ValueError(f'{field} — нужен непустой список')
    return items


def fields(record, names, context):
    if not isinstance(record, dict):
        raise ValueError(f'{context} — ожидается объект')
    for name in names.split():
        text(record.get(name), f'{context}.{name}')


def validate(d):
    fields(d, 'id title kicker book theoryHtml teacherNotesHtml', 'lesson')
    match = ID.fullmatch(d['id'])
    if not match:
        raise ValueError('id — ожидается a, ma, g или mg и номер от 1 до 99')
    prefix, number = match.groups()
    index, label = COURSES[prefix]
    for field, expected in [('indexPage', index), ('subject', label.split(' · ')[0])]:
        if d.setdefault(field, expected) != expected:
            raise ValueError(f'{field} для {d["id"]} должен быть «{expected}»')
    previous = d.setdefault('previousId', prefix + str(int(number) - 1) if number != '1' else None)
    if previous is not None:
        m = ID.fullmatch(text(previous, 'previousId'))
        if not m or m[1] != prefix or previous == d['id']:
            raise ValueError('previousId должен ссылаться на другой урок того же учебника')
    if 'source' in d and not isinstance(d['source'], dict):
        raise ValueError('source — ожидается объект')
    if 'printedPages' in d.get('source', {}):
        text(d['source']['printedPages'], 'source.printedPages')
    if type(d.get('durationMinutes')) is not int or d['durationMinutes'] < 1:
        raise ValueError('durationMinutes — укажите продолжительность урока в минутах')
    for key in ('goals', 'prerequisites'):
        for i, item in enumerate(sequence(d.get(key), key), 1):
            text(item, f'{key}[{i}]')
    for key, names in [('examples', 'title problemHtml solutionHtml'), ('practice', 'promptHtml solutionHtml'),
                       ('homework', 'promptHtml solutionHtml'), ('slides', 'title bodyHtml notes')]:
        for i, item in enumerate(sequence(d.get(key), key), 1):
            fields(item, names, f'{key}[{i}]')
            if 'journalText' in item:
                text(item['journalText'], f'{key}[{i}].journalText')
    if len(d['slides']) > 99:
        raise ValueError('Доска поддерживает до 99 слайдов на один урок')
    quizzes = d.get('quizzes')
    if isinstance(quizzes, dict):
        quizzes = [quizzes.get('class'), quizzes.get('home')]
    if not isinstance(quizzes, list) or len(quizzes) != 2:
        raise ValueError('quizzes — нужны две самопроверки, в классе и дома')
    for name, quiz in zip(('class', 'home'), quizzes):
        for i, q in enumerate(sequence(quiz, 'quizzes.' + name), 1):
            where = f'quizzes.{name}[{i}]'
            fields(q, 'promptHtml answer explanationHtml', where)
            if 'options' in q:
                opts = sequence(q['options'], where + '.options')
                if not 2 <= len(opts) <= 4:
                    raise ValueError(f'{where} — нужно от 2 до 4 вариантов')
                for option in opts:
                    text(option, where + '.options')
                if len({s.strip() for s in opts}) != len(opts):
                    raise ValueError(f'{where} — варианты ответа повторяются')
                if q['answer'] not in list('abcd'[:len(opts)]):
                    raise ValueError(f'{where}.answer — укажите одну букву существующего варианта')
            elif any(not alt.strip() for alt in q['answer'].split('|')):
                raise ValueError(f'{where}.answer — пустой вариант короткого ответа')
    d['quizzes'] = quizzes
    return d


def load(path):
    try:
        return validate(json.loads(path.read_text(encoding='utf-8')))
    except ValueError as exc:
        raise ValueError(f'{path.name}: {exc}') from exc


def discover(folder, selected=None):
    folder = Path(folder)
    if not folder.is_dir():
        raise ValueError(f'Нет папки с исходниками {folder}')
    files = sorted(p for p in folder.glob('*.json') if ID.fullmatch(p.stem))
    if (folder / 'lesson.json').is_file():
        files.append(folder / 'lesson.json')
    if selected:
        if len(set(selected)) != len(selected) or not all(ID.fullmatch(v) for v in selected):
            raise ValueError('Укажите разные идентификаторы уроков, например a21 g22')
        files = [p for p in files if p.stem in selected or p.stem == 'lesson']
    lessons = {}
    for path in files:
        d = load(path)
        key = d['id']
        if path.stem not in (key, 'lesson'):
            raise ValueError(f'{path.name} — id не совпадает с именем файла')
        if selected and key not in selected:
            continue
        if key in lessons:
            raise ValueError(f'{key} — найдено два исходника')
        lessons[key] = d
    missing = set(selected or []) - lessons.keys()
    if missing:
        raise ValueError('Не найдены уроки ' + ', '.join(sorted(missing)))
    if not lessons:
        raise ValueError('Нет исходников. Укажите папку с lesson.json или файлами вида g22.json')
    ordered = []
    while lessons:
        ready = [key for key, d in lessons.items() if d['previousId'] not in lessons]
        if not ready:
            raise ValueError('Циклические ссылки previousId в уроках ' + ', '.join(lessons))
        ordered.extend(lessons.pop(key) for key in ready)
    return ordered
