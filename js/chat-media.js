'use strict';

window.caseiraoChatMedia = (() => {
  const maxBytes = 4 * 1024 * 1024;
  const extensions = {
    'image/jpeg':'jpg', 'image/png':'png', 'image/webp':'webp', 'image/gif':'gif',
    'application/pdf':'pdf', 'text/plain':'txt', 'audio/webm':'webm', 'audio/ogg':'ogg',
    'audio/mp4':'m4a', 'audio/mpeg':'mp3', 'audio/wav':'wav', 'audio/aac':'aac',
  };
  const mime = value => value.split(';')[0].toLowerCase();
  function button(text) {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = text;
    return control;
  }

  function composer(form, input, feedback) {
    const tools = document.createElement('div');
    tools.className = 'chatMediaTools';
    const choose = button('📎 Anexar');
    const record = button('🎙 Gravar');
    const remove = button('Remover anexo');
    remove.hidden = true;
    const label = document.createElement('span');
    label.setAttribute('role','status');
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = Object.keys(extensions).join(',');
    picker.hidden = true;
    record.hidden = !navigator.mediaDevices?.getUserMedia || !window.MediaRecorder;
    const playback = document.createElement('audio');
    playback.controls = true;
    playback.hidden = true;
    tools.append(choose, record, remove, label, picker, playback);
    form.append(tools);
    let file;
    let previewUrl;
    let recorder;
    let startPending = false;
    let epoch = 0;
    let timer;
    let busy = false;

    function update() {
      choose.disabled = remove.disabled = busy || startPending || !!recorder;
      record.disabled = busy || startPending;
      input.required = !file;
    }
    function select(next) {
      if (next && (!Object.hasOwn(extensions,mime(next.type)) || !next.size || next.size > maxBytes)) {
        feedback.textContent = 'Use uma foto, um áudio, um PDF ou um TXT de até 4 MB.';
        return;
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = undefined;
      playback.removeAttribute('src');
      playback.hidden = !next?.type.startsWith('audio/');
      if (!playback.hidden) {
        previewUrl = URL.createObjectURL(next);
        playback.src = previewUrl;
      }
      file = next;
      remove.hidden = !file;
      label.textContent = file?.name || '';
      update();
    }
    choose.onclick = () => picker.click();
    picker.onchange = () => {
      if (picker.files[0]) select(picker.files[0]);
      picker.value = '';
    };
    remove.onclick = () => select();
    record.onclick = async () => {
      if (recorder) {
        if (recorder.state === 'recording') recorder.stop();
        return;
      }
      const attempt = ++epoch;
      startPending = true;
      update();
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({audio:true});
        if (attempt !== epoch || !form.isConnected || tools.hidden) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        const type = ['audio/webm','audio/mp4','audio/ogg'].find(value => MediaRecorder.isTypeSupported(value));
        const active = new MediaRecorder(stream,type ? {mimeType:type} : undefined);
        const chunks = [];
        active.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
        active.onstop = () => {
          stream.getTracks().forEach(track => track.stop());
          if (attempt !== epoch) return;
          clearTimeout(timer);
          recorder = undefined;
          record.textContent = '🎙 Gravar';
          const format = mime(active.mimeType || chunks[0]?.type || '');
          select(new File(chunks,'Áudio do chat.' + (extensions[format] || 'audio'),{type:format}));
          label.textContent = file?.name || '';
          update();
        };
        active.start();
        recorder = active;
        record.textContent = '■ Parar';
        label.textContent = 'Gravando áudio…';
        timer = setTimeout(() => {
          if (active.state === 'recording') active.stop();
        },60000);
      } catch {
        stream?.getTracks().forEach(track => track.stop());
        if (attempt === epoch) feedback.textContent = 'Não foi possível gravar. Confira a permissão do microfone.';
      } finally {
        if (attempt === epoch) {
          startPending = false;
          update();
        }
      }
    };
    return {
      get file() { return file; },
      get recording() { return startPending || !!recorder; },
      setBusy(value) { busy = value; update(); },
      reset(visible = true) {
        epoch++;
        clearTimeout(timer);
        if (recorder?.state === 'recording') recorder.stop();
        recorder = undefined;
        startPending = busy = false;
        tools.hidden = !visible;
        record.textContent = '🎙 Gravar';
        select();
      },
    };
  }

  function encode(file) {
    if (!file) return Promise.resolve(undefined);
    return new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Não foi possível ler o anexo.'));
      reader.onload = () => resolve({
        name:file.name.slice(0,120), type:mime(file.type), data:reader.result.split(',')[1],
      });
      reader.readAsDataURL(file);
    });
  }

  function render(row, load, bubble) {
    const type = row.attachment_type;
    if (!Object.hasOwn(extensions,type)) return;
    const image = type.startsWith('image/');
    const audio = type.startsWith('audio/');
    const open = button(audio ? 'Ouvir áudio' : image ? 'Ver foto' : 'Baixar ' + row.attachment_name);
    open.className = 'chatMediaOpen';
    bubble.append(open);
    open.onclick = async () => {
      open.disabled = true;
      try {
        const {data} = await load(String(row.id));
        if (!open.isConnected) return;
        if (image || audio) {
          const preview = document.createElement(image ? 'img' : 'audio');
          preview.className = 'chatMediaPreview';
          preview.src = 'data:' + type + ';base64,' + data;
          if (image) preview.alt = row.attachment_name;
          else preview.controls = true;
          open.replaceWith(preview);
          if (audio) void preview.play().catch(() => {});
        } else {
          const link = document.createElement('a');
          link.href = 'data:' + type + ';base64,' + data;
          link.download = row.attachment_name.replace(/\.[^.]+$/,'') + '.' + extensions[type];
          link.click();
        }
      } catch {
        open.textContent = 'Tentar abrir anexo novamente';
      } finally {
        open.disabled = false;
      }
    };
  }

  return {composer,encode,render};
})();
