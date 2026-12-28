"""Public practice clients and the output of the lesson generator, without private files."""
import json
import re
import unittest
from pathlib import Path

from scripts import build_lesson_pack as builder

ROOT = Path(__file__).resolve().parents[1]


class PracticeTests(unittest.TestCase):
    def assert_client(self, source, page, client):
        self.assertIn(f'dataset.page="{page}"', source)
        self.assertEqual(source.count(f'src="assets/{client}.js"'), 1)
        self.assertEqual(source.count(f'href="assets/{client}.css"'), 1)
        self.assertNotRegex(source, r'edu_ws_save|edu_check_quiz|var (WS|QID) =|\.wsbar\{|\.qz-q\{')
        self.assertNotRegex(source, r'data-key|"answer"\s*:|TEACHER-ONLY-|teacherNotesHtml|explanationHtml')

    def test_existing_pages_use_the_shared_clients(self):
        for client, patterns in [('quiz', ['quiz-*.html', 'kr-*.html']), ('worksheet', ['ws*.html'])]:
            for pattern in patterns:
                for path in ROOT.glob(pattern):
                    if path.name.startswith(('quiz-inf', 'wsinf')):
                        continue  # Informatics has a different format and its own client.
                    with self.subTest(page=path.stem):
                        source = path.read_text()
                        self.assert_client(source, path.stem, client)
                        if client == 'worksheet':
                            self.assertEqual(source.count('id="wsBar"'), 1)
                            self.assertEqual(source.count('class="sheet"'), 1)
                            continue
                        questions = re.findall(r'<div class="qz-q" data-q="(\d+)">', source)
                        self.assertTrue(questions)
                        self.assertEqual(questions, [str(n+1) for n in range(len(questions))])
                        special = re.search(r'<script type="application/json" id="quizFeedback">(.*?)</script>', source, re.S)
                        if special:
                            for q, options in json.loads(special[1]).items():
                                self.assertIn(q, questions)
                                self.assertEqual(len(options), source.count(f'type="radio" name="q{q}"'))

    def test_generated_lesson_keeps_private_data_out_of_student_pages(self):
        task = {'promptHtml': 'x + 1', 'solutionHtml': 'PRIVATE-SOLUTION'}
        choice = {'promptHtml': 'Вопрос', 'options': ['1', '2', '3', '4'],
                  'answer': 'b', 'explanationHtml': 'PRIVATE-EXPLANATION'}
        written = {'promptHtml': 'Значение x', 'answer': 'PRIVATE-KEY', 'explanationHtml': 'PRIVATE-EXPLANATION'}
        data = {
            'id': 'g22', 'indexPage': 'geometry.html', 'title': 'A & B', 'kicker': 'Урок 22',
            'book': 'Проверка', 'source': {'printedPages': '1–2'}, 'teacherNotesHtml': 'PRIVATE-NOTES',
            'practice': [task] * 6, 'homework': [task] * 6,
            'quizzes': [[choice, written] * 3, [written, choice] * 3],
            'slides': [{'title': 'Слайд', 'notes': 'PRIVATE-NOTES', 'bodyHtml': 'Текст'}] * 10,
            'durationMinutes': 60, 'goals': ['Разобрать пример'], 'prerequisites': ['Сложение'],
            'theoryHtml': 'Теория', 'previousId': 'g21', 'subject': 'Геометрия',
            'examples': [{'title': 'Пример', 'problemHtml': 'Условие', 'solutionHtml': 'Пример решения'}] * 3,
        }
        slide, ws = builder.assets(data)
        self.assertEqual((slide, ws), ('s22', 'ws22'))
        lesson = builder.shell(data['id'], data['title'], builder.lesson(data))
        self.assertIn('href="ws22.html"', lesson)
        self.assertIn('href="s22.html"', lesson)
        slides = builder.slides(data)
        self.assertEqual(slides.count('class="slide"'), 10)
        pupil = builder.shell(ws, 'Лист', builder.worksheet(data), 'worksheet')
        teacher = builder.worksheet(data, teacher=True)
        self.assert_client(pupil, ws, 'worksheet')
        self.assertIn('data-worksheet="ws22"', teacher)
        self.assertNotIn('<script', teacher)
        for marker in ('SOLUTION', 'EXPLANATION', 'KEY', 'NOTES'):
            self.assertIn('PRIVATE-' + marker, teacher)
        for sheet in (pupil, teacher):
            fields = re.findall(r'class="(blank|lines)"', sheet)
            self.assertEqual(fields, ['blank'] * 3 + ['lines'] * 6 + ['blank'])
        self.assertNotIn('PRIVATE-', lesson + slides + pupil)
        for variant, suffix in enumerate('ab'):
            quiz = builder.quiz(data, variant)
            self.assert_client(quiz, 'quiz-g22' + suffix, 'quiz')
            self.assertIn('A &amp; B', quiz)
            self.assertIn('href="geometry.html" class="on"', quiz)
            self.assertEqual(quiz.count('class="qz-q"'), 6)
            self.assertEqual(quiz.count('type="radio"'), 12)
            self.assertEqual(quiz.count('type="text"'), 3)
            self.assertNotIn('PRIVATE-', quiz)
