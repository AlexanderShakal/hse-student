window.onload = function () {
  const form = document.querySelector('#feedback-form');
  const result = document.querySelector('#result');
  const download = document.querySelector('#download');
  const publish = document.querySelector('#publish');
  const owner = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i)?.[1];
  const repo = location.pathname.split('/')[1];
  const issues = owner && /^[\w.-]+$/.test(repo) && !repo.endsWith('.html')
    ? 'https://github.com/' + owner + '/' + repo + '/issues/new'
    : null;

  form.querySelector('button').disabled = false;
  if (issues) {
    document.querySelector('#online-note').textContent =
      ' или перейти в GitHub для публикации. Опубликованный текст будет виден всем';
  }

  form.addEventListener('input', () => {
    result.hidden = true;
    form.querySelectorAll('[required]').forEach(field => field.setCustomValidity(''));
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    for (const field of form.querySelectorAll('[required]')) {
      if (!field.value.trim()) {
        field.setCustomValidity('Введите хотя бы один символ кроме пробела.');
        field.reportValidity();
        return;
      }
    }
    const data = new FormData(form);
    const body = [
      data.get('topic'),
      'Автор: ' + data.get('author').trim() + ' (' + data.get('role') + ')',
      '',
      data.get('message').trim()
    ];
    if (data.has('followup')) body.push('', 'Хотелось бы увидеть разбор в дневнике.');
    const message = body.join('\n');
    document.querySelector('#preview').textContent = message;
    if (download.href) URL.revokeObjectURL(download.href);
    download.href = URL.createObjectURL(new Blob([message], {type: 'text/plain;charset=utf-8'}));
    if (issues) {
      publish.href = issues + '?' + new URLSearchParams({title: data.get('topic'), body: message});
      publish.hidden = false;
    }
    result.hidden = false;
    result.querySelector('h2').focus();
  });
};
