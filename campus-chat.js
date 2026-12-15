const campusCoordinates = [55.80333, 37.40980];
const campusZoom = 16;
const maximumRecordingMs = 60_000;

const replyTopics = [
  {
    keywords: /^(кампус|корпус|адрес|карт|строгино|миэм|метро)/u,
    replies: [
      'Корпус МИЭМ находится в Строгине, на Таллинской улице, 34. Его метка есть на карте.',
      'На карте нажми на метку МИЭМ. Кнопка «К корпусу» возвращает карту к зданию.'
    ]
  },
  {
    keywords: /^(математик|уравнени|график|лекци|семинар|уч[её]б|заняти|учиш)/u,
    replies: [
      'На семинарах по дифференциальным уравнениям я проверяю решение подстановкой в исходное уравнение.',
      'В прикладной математике мне нравится сравнивать решение на бумаге с численным графиком.',
      'Если зафиксировать y = 0, поверхность на главной странице превращается в сечении в синусоиду.'
    ]
  },
  {
    keywords: /^(python|питон|код|программ|проект|восстановлен|изображени)/u,
    replies: [
      'Для вычислений и графиков я использую Python. Так удобно проверять результаты из конспекта.',
      'Один из проектов, которые меня интересуют, — восстановление пропусков на изображениях.'
    ]
  },
  {
    keywords: /^(привет|здравствуй|здравствуйте|здорово)$/u,
    replies: [
      'Привет! Что интереснее обсудить — учёбу, Python или кампус?',
      'Рад тебя видеть! Спроси, например, как найти корпус МИЭМ.'
    ]
  }
];

function selectReply(message, previousReply) {
  const words = message.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const matches = replyTopics
    .filter(topic => words.some(word => topic.keywords.test(word)))
    .flatMap(topic => topic.replies);

  if (matches.length === 0) {
    return 'Попробуй спросить про учёбу, Python или корпус МИЭМ.';
  }

  const choices = matches.filter(reply => reply !== previousReply);
  return choices[Math.floor(Math.random() * choices.length)];
}

function initCampusMap() {
  const status = document.querySelector('#map-status');
  const centerButton = document.querySelector('#center-campus');
  const leaflet = window.L;

  if (!leaflet) {
    status.hidden = false;
    status.textContent = 'Карта временно недоступна. Адрес можно открыть по ссылке ниже.';
    return;
  }

  const map = leaflet.map('campus-map', {
    scrollWheelZoom: false,
    zoomControl: false
  }).setView(campusCoordinates, campusZoom);

  leaflet.control.zoom({
    zoomInTitle: 'Приблизить',
    zoomOutTitle: 'Отдалить'
  }).addTo(map);

  const tiles = leaflet.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  });
  tiles.on('loading', () => { status.hidden = true; });
  tiles.on('tileerror', () => {
    status.hidden = false;
    status.textContent = 'Часть карты не загрузилась. Ссылку на адрес можно открыть ниже.';
  });
  tiles.addTo(map);

  const marker = leaflet.marker(campusCoordinates, {
    alt: 'Учебный корпус МИЭМ НИУ ВШЭ'
  }).addTo(map).bindPopup('<strong>МИЭМ НИУ ВШЭ</strong><br>Таллинская улица, 34');

  centerButton.disabled = false;
  centerButton.addEventListener('click', () => {
    map.setView(campusCoordinates, campusZoom);
    marker.openPopup();
  });
}

function initChat() {
  const log = document.querySelector('#chat-log');
  const messages = document.querySelector('#chat-messages');
  const form = document.querySelector('#chat-form');
  const input = document.querySelector('#chat-input');
  const sendButton = form.querySelector('button[type="submit"]');
  const voiceButton = document.querySelector('#record-voice');
  const status = document.querySelector('#voice-status');
  const recordings = [];
  let previousReply = '';
  let capture = null;
  let requestVersion = 0;

  function addMessage(author, text, audioUrl) {
    const item = document.createElement('li');
    item.className = author === 'Вы' ? 'chat-message is-visitor' : 'chat-message';
    const name = document.createElement('strong');
    name.textContent = author;
    const message = document.createElement('p');
    message.textContent = text;
    item.append(name, message);

    if (audioUrl) {
      const audio = document.createElement('audio');
      audio.controls = true;
      audio.preload = 'metadata';
      audio.setAttribute('aria-label', 'Голосовое сообщение');
      audio.addEventListener('error', () => {
        message.textContent = 'Голосовое не воспроизводится. Попробуйте записать его ещё раз.';
        audio.remove();
        URL.revokeObjectURL(audioUrl);
      }, { once: true });
      item.append(audio);
      audio.src = audioUrl;
    }

    messages.append(item);
    log.scrollTop = log.scrollHeight;
  }

  sendButton.disabled = false;
  input.addEventListener('input', () => input.setCustomValidity(''));

  form.addEventListener('submit', event => {
    event.preventDefault();
    const message = input.value.trim();

    if (!message) {
      input.setCustomValidity('Введите текст сообщения.');
      input.reportValidity();
      return;
    }

    addMessage('Вы', message);
    previousReply = selectReply(message, previousReply);
    addMessage('Александр · автоответ', previousReply);
    form.reset();
    input.focus();
  });

  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder !== 'function') {
    status.textContent = 'Запись с микрофона доступна в поддерживаемом браузере по HTTPS.';
    return;
  }

  function releaseStream(stream) {
    stream.getTracks().forEach(track => track.stop());
  }

  function resetRecorder(message) {
    window.clearTimeout(capture.timer);
    releaseStream(capture.stream);
    capture = null;
    voiceButton.disabled = false;
    voiceButton.dataset.recording = 'false';
    voiceButton.textContent = 'Записать голосовое';
    status.textContent = message;
  }

  function saveRecording(recording) {
    if (capture !== recording) return;

    const mimeType = recording.recorder.mimeType || recording.chunks[0]?.type;
    const audio = new Blob(recording.chunks, { type: mimeType });
    if (audio.size === 0) {
      resetRecorder('Запись пуста. Попробуйте ещё раз.');
      return;
    }

    const audioUrl = URL.createObjectURL(audio);
    recordings.push(audioUrl);
    addMessage('Вы', 'Голосовое сообщение', audioUrl);
    addMessage('Александр · автоответ', 'Голосовое добавлено. Для ответа по теме напиши вопрос текстом.');
    resetRecorder('Голосовое сообщение добавлено в чат.');
  }

  function stopRecording(recording) {
    if (recording.recorder.state !== 'recording') return;

    voiceButton.disabled = true;
    window.clearTimeout(recording.timer);
    recording.recorder.stop();
  }

  voiceButton.disabled = false;
  voiceButton.addEventListener('click', async () => {
    if (capture) {
      stopRecording(capture);
      return;
    }

    const version = ++requestVersion;
    voiceButton.disabled = true;
    status.textContent = 'Ожидаю разрешения на доступ к микрофону…';
    let stream;

    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (version !== requestVersion) {
        releaseStream(stream);
        return;
      }

      const recorder = new MediaRecorder(stream);
      const recording = { recorder, stream, chunks: [], timer: null };
      recorder.addEventListener('dataavailable', event => {
        if (event.data.size) recording.chunks.push(event.data);
      });
      recorder.addEventListener('stop', () => saveRecording(recording), { once: true });
      recorder.addEventListener('error', () => {
        if (capture === recording) resetRecorder('Запись прервалась. Попробуйте ещё раз.');
      }, { once: true });

      recorder.start();
      capture = recording;
      recording.timer = window.setTimeout(() => stopRecording(recording), maximumRecordingMs);
      voiceButton.disabled = false;
      voiceButton.dataset.recording = 'true';
      voiceButton.textContent = 'Остановить и добавить';
      status.textContent = 'Идёт запись · до 60 секунд.';
      voiceButton.focus();
    } catch (error) {
      if (stream) releaseStream(stream);
      if (version !== requestVersion) return;

      voiceButton.disabled = false;
      status.textContent = error.name === 'NotAllowedError'
        ? 'Доступ к микрофону отклонён. Разрешите его в настройках сайта.'
        : 'Не удалось начать запись. Проверьте подключение микрофона.';
    }
  });

  window.addEventListener('pagehide', event => {
    requestVersion++;
    if (capture) resetRecorder('');
    voiceButton.disabled = false;
    if (!event.persisted) recordings.forEach(url => URL.revokeObjectURL(url));
  });
}

window.onload = function () {
  initChat();
  initCampusMap();
};
