// The answer key stays on the server. Option labels come from the question itself.
(function (K) {
  'use strict';
  const id = document.documentElement.dataset.page;
  const homework = new URLSearchParams(location.search).get('hw');
  const form = document.getElementById('qzForm');
  const go = document.getElementById('qzGo');
  const again = document.getElementById('qzAgain');
  const message = document.getElementById('qzMsg');
  const score = document.getElementById('qzScore');
  const progress = document.getElementById('qzHist');
  const questions = Array.from(form.querySelectorAll('[data-q]'));
  // Some pages have typeset fractions in the explanation and compact labels in the form.
  const feedback = JSON.parse(document.getElementById('quizFeedback')?.textContent || '{}');
  const bar = form.querySelector('.qz-bar');
  let role, confirmPartial = false, attempt = 0;
  go.disabled = true;

  async function history() {
    const current = attempt;
    const result = await K.sb.rpc('edu_my_quiz_results');
    if (result.error || !result.data || current !== attempt) return;
    const mine = result.data.filter(row => row.quiz === id);
    if (!mine.length) return;
    const best = mine.reduce((a, b) => b.score > a.score ? b : a);
    const date = new Date(best.created_at).toLocaleDateString('ru-RU', {day:'2-digit', month:'2-digit'});
    progress.hidden = false;
    progress.textContent = 'Попыток: ' + mine.length + ' · лучший результат ' + best.score + ' из ' + best.total + ' (' + date + ')';
  }

  function showAnswer(item) {
    const box = questions.find(q => q.dataset.q === String(item.q));
    if (!box) return;
    box.classList.add(item.ok ? 'ok' : 'bad');
    const result = box.querySelector('.qz-res');
    result.hidden = false;
    result.textContent = item.ok ? '✓ Верно' : '✗ Неверно · правильный ответ: ';
    if (!item.ok) {
      const options = Array.from(box.querySelectorAll('input[type=radio]'));
      const index = options.findIndex(option => option.value === item.answer);
      const formatted = feedback[item.q]?.[index];
      if (formatted) result.insertAdjacentHTML('beforeend', formatted);
      else if (index >= 0) result.append(options[index].nextElementSibling.cloneNode(true));
      else result.append(String(item.answer));
    }
    box.querySelectorAll('input').forEach(input => { input.disabled = true; });
  }

  async function showHomeworkReminder(current) {
    const result = await K.sb.rpc('edu_my_homework');
    if (current !== attempt) return;
    const lesson = result.data?.find(row => row.id === homework);
    if (!lesson?.homework || lesson.photos?.length || lesson.student_comment) return;
    const note = document.createElement('p');
    note.className = 'qz-todo';
    note.style.cssText = 'margin:10px 0 0;font-weight:800';
    const link = document.createElement('a');
    link.href = 'homework.html#' + lesson.id;
    link.textContent = 'на странице «Домашка»';
    note.append('В этой домашке есть ещё задачи из тетради: «' + lesson.homework + '». Сфотографируй решение и сдай его — ', link, '.');
    score.append(note);
  }

  function showScore(data) {
    const ratio = data.score / data.total;
    score.hidden = false;
    score.className = 'qz-score' + (ratio >= .8 ? ' me-ok' : '');
    score.style.background = ratio >= .8 ? 'var(--mint)' : ratio >= .5 ? 'var(--butter)' : 'var(--peach)';
    const title = document.createElement('b');
    title.textContent = data.score + ' из ' + data.total;
    score.replaceChildren(title, ratio >= .8 ? 'Отлично! ' : ratio >= .5 ? 'Неплохо, но есть что повторить. ' : 'Стоит повторить тему и пройти ещё раз. ');
    if (data.homework) {
      const back = document.createElement('a');
      back.href = 'homework.html';
      back.textContent = '← К домашке';
      score.append(data.first ? 'Засчитано как домашнее задание — учитель видит результат. ' :
        'Это тренировочная попытка: в домашке уже засчитана первая. ', back);
      if (homework) showHomeworkReminder(attempt).catch(() => {});
    } else {
      score.append(data.saved ? 'Результат сохранён — учитель его увидит.' :
        role === 'teacher' ? 'Режим учителя: результат не сохраняется.' : 'Результат не сохранён: аккаунт ещё не привязан к журналу — напиши учителю.');
    }
    go.hidden = true;
    again.hidden = false;
    bar.style.position = 'static';
    score.scrollIntoView({behavior: 'smooth', block: 'start'});
    if (data.saved) history().catch(() => {});
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (go.disabled || go.hidden) return;
    const answers = {};
    for (const box of questions) {
      answers[box.dataset.q] = box.querySelector('input[type=radio]:checked, input[type=text]')?.value || '';
    }
    const empty = Object.values(answers).filter(value => !value.trim()).length;
    if (empty && !confirmPartial) {
      message.textContent = 'Без ответа: ' + empty + '. Нажми «Проверить» ещё раз, чтобы сдать так.';
      confirmPartial = true;
      return;
    }
    go.disabled = true;
    confirmPartial = false;
    message.textContent = 'Проверяю…';
    const params = {p_quiz: id, p_answers: answers};
    if (homework) params.p_lesson = homework;
    let result;
    try {
      result = await K.sb.rpc('edu_check_quiz', params);
    } catch { result = null; }
    go.disabled = false;
    if (!result?.data || result.error) {
      message.textContent = 'Не получилось проверить. Проверь интернет и попробуй ещё раз.';
      return;
    }
    attempt++;
    message.textContent = '';
    result.data.items.forEach(showAnswer);
    showScore(result.data);
  });

  again.addEventListener('click', () => {
    attempt++;
    form.reset();
    for (const box of questions) {
      box.classList.remove('ok', 'bad');
      box.querySelector('.qz-res').hidden = true;
      box.querySelectorAll('input').forEach(input => { input.disabled = false; });
    }
    score.hidden = true;
    go.hidden = false;
    again.hidden = true;
    bar.style.position = '';
    window.scrollTo({top: 0, behavior: 'smooth'});
  });

  K.state.then(state => {
    if (!state?.session || !K.sb) return;
    role = state.role;
    go.disabled = false;
    history().catch(() => {});
    if (homework) {
      const notice = document.getElementById('qzHw');
      notice.hidden = false;
      notice.innerHTML = '<p style="margin:0"><b>Тест из домашнего задания.</b> Учителю уйдёт результат первой попытки — не торопись. Потом можно проходить ещё раз для тренировки.</p>';
    }
  });
})(window.KABINET);
