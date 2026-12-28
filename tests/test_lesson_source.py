"""Contract of the lesson source, independent of protected content and the database."""
import json
from pathlib import Path
import tempfile
import unittest

from scripts import build_lesson_pack as builder
from scripts.lesson_source import discover, validate


def sample(key):
    task = dict(promptHtml='x<sup>2</sup> + log<sub>3</sub> 9', solutionHtml='private')
    question = dict(promptHtml='A?', options=['a', 'b', 'c'], answer='a', explanationHtml='private')
    return dict(id=key, title='Проверка', kicker='§ 12', book='Пособие',
                teacherNotesHtml='private', durationMinutes=45, theoryHtml='Пример',
                goals=['Цель'], prerequisites=['Тема'], examples=[dict(title='A', problemHtml='B', solutionHtml='C')],
                practice=[task]*3, homework=[task]*5, quizzes=dict(home=[question]*2, **{'class': [question]}),
                slides=[dict(title='A', bodyHtml='B', notes='private')]*3)


class LessonSourceTests(unittest.TestCase):
    def test_address_rules_and_optional_page_numbers(self):
        for key, slide, sheet, index in [('a21','sa21','wsa21','algebra.html'),
                                          ('g22','s22','ws22','geometry.html'),
                                          ('ma27','sma27','wsma27','algebra-m.html'),
                                          ('mg25','smg25','wsmg25','geometry-m.html')]:
            data = validate(sample(key))
            self.assertEqual(builder.assets(data), (slide,sheet))
            self.assertEqual(data['indexPage'],index)
            self.assertIn('Пособие',builder.meta(data))
            self.assertNotIn('стр.',builder.meta(data))

    def test_variable_counts_and_odd_last_pages(self):
        data = validate(sample('ma27'))
        self.assertIn('3 / 3',builder.slides(data))
        self.assertIn('Д1–Д5',builder.lesson(data))
        self.assertIn('1 вопрос.',builder.quiz(data,0))
        self.assertIn('2 вопроса.',builder.quiz(data,1))
        self.assertEqual([builder.how_many(n) for n in (11,21,24)],['11 вопросов','21 вопрос','24 вопроса'])
        pupil = builder.print_sheet(data)
        teacher = builder.print_sheet(data,True)
        self.assertEqual(pupil.count('class="page"'),2)
        self.assertEqual(teacher.count('class="page"'),5)
        self.assertIn('П3.',pupil)
        self.assertIn('<h2>Д5</h2>',teacher)
        self.assertNotIn('private',pupil)
        self.assertEqual(builder.journal_text(data).splitlines()[-1], 'Д5. x^(2) + log_(3) 9')

    def test_nested_fraction_and_diagram(self):
        data = validate(sample('a21'))
        task = data['homework'][0]
        task['promptHtml'] = '<span class="fr"><span>x + 3</span><span>2</span></span><sup>3</sup>'
        self.assertIn('((x + 3)/(2))^(3)',builder.journal_text(data))
        task['promptHtml'] = '<svg></svg>'
        with self.assertRaisesRegex(ValueError,'journalText'):
            builder.journal_text(data)
        task['journalText'] = 'График на рисунке 1'
        self.assertIn('Д1. График на рисунке 1',builder.journal_text(data))

    def test_bad_ids_cross_course_references_and_keys(self):
        for patch in [dict(id='../a12'),dict(id='g000'),dict(previousId='a19'),
                      dict(previousId='g22'),dict(indexPage='algebra.html'),dict(homework=[]),
                      dict(slides=[]),dict(durationMinutes=0),dict(quizzes=[])]:
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                validate({**sample('g22'),**patch})
        for answer in ['d','ab','']:
            data = sample('g22')
            data['quizzes']['home'][0]['answer'] = answer
            with self.assertRaisesRegex(ValueError,'answer'):
                validate(data)

    def test_batch_selects_orders_and_rejects_cycles_before_writing(self):
        with tempfile.TemporaryDirectory() as name:
            folder = Path(name)
            def put(key, previous):
                source = dict(sample(key), previousId=previous)
                (folder/(key+'.json')).write_text(json.dumps(source))
            put('a10','a9')
            put('a9','a8')
            (folder/'quiz-rows.json').write_text('[]')
            self.assertEqual([d['id'] for d in discover(folder)],['a9','a10'])
            self.assertEqual([d['id'] for d in discover(folder,['a10'])],['a10'])
            with self.assertRaisesRegex(ValueError,'Не найдены'):
                discover(folder,['a11'])
            with self.assertRaisesRegex(ValueError,'уже существует'):
                builder.build(discover(folder),folder)
            self.assertTrue((folder/'a10.json').exists())
            put('a9','a10')
            with self.assertRaisesRegex(ValueError,'Циклические'):
                discover(folder)

    def test_no_absolute_private_path_in_protected_backup(self):
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            data = validate(dict(sample('a21'),source={'path':'/private/book.pdf'}))
            protected = builder.write_pages(data,root,root)
            self.assertNotIn('path',protected['sources/a21']['source'])
            self.assertEqual(data['source']['path'],'/private/book.pdf')
            self.assertIn('private',protected['a21']['html'])
            for page in ['a21','sa21','wsa21','quiz-a21a','quiz-a21b']:
                self.assertNotIn('private',(root/(page+'.html')).read_text())
