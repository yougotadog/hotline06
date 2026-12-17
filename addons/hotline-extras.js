(function() {
  const BG_KEY = 'hotline06_custom_bg';

  function getMainCanvas() {
    const all = Array.from(document.querySelectorAll('h1, h2, div, span'));
    const welcomeEl = all.find(el => el.textContent && el.textContent.includes('WELCOME TO YOUR SPACE'));
    if (welcomeEl) {
      let panel = welcomeEl.parentElement;
      while (panel && panel.parentElement && panel.offsetWidth < window.innerWidth * 0.5) {
        panel = panel.parentElement;
      }
      return panel || document.body;
    }
    return document.body;
  }

  function applySavedBg() {
    const saved = localStorage.getItem(BG_KEY);
    const canvas = getMainCanvas();
    if (!saved || !canvas) return;

    if (saved.startsWith('http') || saved.startsWith('data:')) {
      canvas.style.setProperty('background-image', `url("${saved}")`, 'important');
      canvas.style.setProperty('background-size', 'cover', 'important');
      canvas.style.setProperty('background-position', 'center', 'important');
      canvas.style.setProperty('background-attachment', 'fixed', 'important');
    } else {
      canvas.style.setProperty('background-image', 'none', 'important');
      canvas.style.setProperty('background-color', saved, 'important');
    }
  }

  function injectCustomizer() {
    if (document.getElementById('h06-bg-addon')) return;
    const canvas = getMainCanvas();
    if (!canvas) return;

    const box = document.createElement('div');
    box.id = 'h06-bg-addon';
    box.style.cssText = 'margin:20px 0;padding:16px;border:1px solid #dfd3ea;border-radius:14px;background:rgba(255,255,255,0.92);max-width:520px;';
    box.innerHTML = `
      <div style="font-weight:bold;color:#4a3b59;margin-bottom:10px;font-size:14px;">✦ Page Background Wallpaper</div>
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;">
        <button type="button" data-bg="#f7f4fa" style="width:26px;height:26px;border-radius:50%;border:1px solid #ccc;background:#f7f4fa;cursor:pointer;"></button>
        <button type="button" data-bg="#ffe8f3" style="width:26px;height:26px;border-radius:50%;border:1px solid #ccc;background:#ffe8f3;cursor:pointer;"></button>
        <button type="button" data-bg="#e6f3ff" style="width:26px;height:26px;border-radius:50%;border:1px solid #ccc;background:#e6f3ff;cursor:pointer;"></button>
        <button type="button" data-bg="#eefbe6" style="width:26px;height:26px;border-radius:50%;border:1px solid #ccc;background:#eefbe6;cursor:pointer;"></button>
        <input type="color" id="h06-color-picker" value="#f7f4fa" style="width:30px;height:30px;border:none;background:none;cursor:pointer;">
      </div>
      <div style="display:flex;gap:6px;">
        <input type="text" id="h06-bg-url" placeholder="Paste image or GIF link..." style="flex:1;padding:7px 10px;border:1px solid #d5c6e0;border-radius:8px;font-size:12px;">
        <button type="button" id="h06-apply-url" style="padding:7px 14px;background:#e65c9c;color:#fff;border:none;border-radius:8px;font-size:12px;font-weight:bold;cursor:pointer;">Set</button>
        <button type="button" id="h06-reset-bg" style="padding:7px 10px;background:#eee;color:#555;border:none;border-radius:8px;font-size:12px;cursor:pointer;">Reset</button>
      </div>
    `;

    box.querySelectorAll('button[data-bg]').forEach(btn => {
      btn.onclick = () => { localStorage.setItem(BG_KEY, btn.dataset.bg); applySavedBg(); };
    });
    box.querySelector('#h06-color-picker').oninput = (e) => { localStorage.setItem(BG_KEY, e.target.value); applySavedBg(); };
    box.querySelector('#h06-apply-url').onclick = () => {
      const url = box.querySelector('#h06-bg-url').value.trim();
      if (url) { localStorage.setItem(BG_KEY, url); applySavedBg(); }
    };
    box.querySelector('#h06-reset-bg').onclick = () => { localStorage.removeItem(BG_KEY); location.reload(); };

    canvas.appendChild(box);
  }

  window.H06_BG = { applySavedBg, injectCustomizer, getMainCanvas };
})();
(function() {
  const CHAT_KEY = 'hotline06_chat_rooms';

  function getRooms() {
    const saved = localStorage.getItem(CHAT_KEY);
    if (saved) return JSON.parse(saved);
    return [
      { id: 'general', name: 'General Lounge', type: 'group', code: 'H06-CLUB', members: ['@miragotadog'], messages: [{ sender: '@miragotadog', text: 'welcome to the hotline06 chat hub!!' }] }
    ];
  }

  function saveRooms(rooms) {
    localStorage.setItem(CHAT_KEY, JSON.stringify(rooms));
  }

  function injectChatHub() {
    if (document.getElementById('h06-chathub-ui')) return;
    const canvas = window.H06_BG.getMainCanvas();
    if (!canvas) return;

    let rooms = getRooms();
    let activeId = rooms[0].id;

    const wrapper = document.createElement('div');
    wrapper.id = 'h06-chathub-ui';
    wrapper.style.cssText = 'display:grid;grid-template-columns:230px 1fr;gap:16px;margin-top:18px;min-height:400px;';

    function render() {
      const activeRoom = rooms.find(r => r.id === activeId) || rooms[0];
      wrapper.innerHTML = `
        <div style="background:rgba(255,255,255,0.92);border:1px solid #dfd3ea;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px;">
          <div style="font-weight:bold;color:#4a3b59;font-size:13px;">💬 Your Chats</div>
          <div style="display:flex;gap:4px;">
            <button id="h06-new-group" style="flex:1;padding:6px;background:#e65c9c;color:#fff;border:none;border-radius:8px;font-size:11px;font-weight:bold;cursor:pointer;">+ Group</button>
            <button id="h06-new-dm" style="flex:1;padding:6px;background:#7c6596;color:#fff;border:none;border-radius:8px;font-size:11px;font-weight:bold;cursor:pointer;">+ Private</button>
          </div>
          <div style="display:flex;gap:4px;">
            <input id="h06-join-code" placeholder="Invite code..." style="width:100%;padding:5px 8px;border:1px solid #d5c6e0;border-radius:7px;font-size:11px;">
            <button id="h06-join-btn" style="padding:5px 8px;background:#eee;border:none;border-radius:7px;font-size:11px;cursor:pointer;">Join</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;margin-top:4px;">
            ${rooms.map(r => `
              <div data-id="${r.id}" style="padding:8px;border-radius:9px;cursor:pointer;font-size:12px;background:${r.id === activeRoom.id ? '#fce7f2' : '#f8f5fc'};border:1px solid ${r.id === activeRoom.id ? '#f3b6d4' : 'transparent'};color:#4a3b59;">
                <div style="font-weight:bold;">${r.type === 'private' ? '🔒' : '👥'} ${r.name}</div>
                <div style="font-size:10px;color:#887899;">${r.members.length} member(s)</div>
              </div>
            `).join('')}
          </div>
        </div>

        <div style="background:rgba(255,255,255,0.92);border:1px solid #dfd3ea;border-radius:14px;padding:14px;display:flex;flex-direction:column;justify-content:space-between;">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #eee;padding-bottom:8px;margin-bottom:10px;">
              <div>
                <span style="font-weight:bold;color:#4a3b59;font-size:15px;">${activeRoom.name}</span>
                <span style="font-size:11px;color:#887899;margin-left:8px;">(${activeRoom.members.join(', ')})</span>
              </div>
              <button id="h06-invite-btn" style="padding:5px 10px;background:#eef6ff;color:#2b6cb0;border:1px solid #bee3f8;border-radius:8px;font-size:11px;font-weight:bold;cursor:pointer;">+ Invite (${activeRoom.code})</button>
            </div>
            <div style="height:260px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;">
              ${activeRoom.messages.map(m => `
                <div style="background:#f8f5fc;padding:8px 12px;border-radius:10px;font-size:13px;">
                  <strong style="color:#e65c9c;">${m.sender}:</strong> <span style="color:#333;">${m.text}</span>
                </div>
              `).join('')}
            </div>
          </div>
          <form id="h06-send-form" style="display:flex;gap:8px;margin-top:10px;">
            <input id="h06-msg-input" placeholder="Say something nice..." style="flex:1;padding:8px 12px;border:1px solid #d5c6e0;border-radius:10px;font-size:13px;">
            <button type="submit" style="padding:8px 16px;background:#e65c9c;color:#fff;border:none;border-radius:10px;font-weight:bold;font-size:13px;cursor:pointer;">Send ✦</button>
          </form>
        </div>
      `;

      wrapper.querySelectorAll('[data-id]').forEach(el => {
        el.onclick = () => { activeId = el.dataset.id; render(); };
      });

      wrapper.querySelector('#h06-new-group').onclick = () => {
        const name = prompt('Group chat name:');
        if (!name) return;
        const code = 'GRP-' + Math.random().toString(36).substring(2, 6).toUpperCase();
        const newRoom = { id: Date.now().toString(), name, type: 'group', code, members: ['@you'], messages: [{ sender: 'System', text: `Group created! Code: ${code}` }] };
        rooms.push(newRoom); activeId = newRoom.id; saveRooms(rooms); render();
      };

      wrapper.querySelector('#h06-new-dm').onclick = () => {
        const friend = prompt('Enter friend @username for private chat:');
        if (!friend) return;
        const code = 'DM-' + Math.random().toString(36).substring(2, 6).toUpperCase();
        const newRoom = { id: Date.now().toString(), name: `DM: ${friend}`, type: 'private', code, members: ['@you', friend], messages: [{ sender: 'System', text: `Private chat started with ${friend}.` }] };
        rooms.push(newRoom); activeId = newRoom.id; saveRooms(rooms); render();
      };

      wrapper.querySelector('#h06-invite-btn').onclick = () => {
        const handle = prompt(`Invite @username to "${activeRoom.name}" (Code: ${activeRoom.code}):`);
        if (handle && !activeRoom.members.includes(handle)) {
          activeRoom.members.push(handle);
          activeRoom.messages.push({ sender: 'System', text: `${handle} was invited!` });
          saveRooms(rooms); render();
        }
      };

      wrapper.querySelector('#h06-join-btn').onclick = () => {
        const code = wrapper.querySelector('#h06-join-code').value.trim().toUpperCase();
        const found = rooms.find(r => r.code === code);
        if (found) { activeId = found.id; render(); }
        else { alert('Invite code not found!'); }
      };

      wrapper.querySelector('#h06-send-form').onsubmit = (e) => {
        e.preventDefault();
        const input = wrapper.querySelector('#h06-msg-input');
        if (!input.value.trim()) return;
        activeRoom.messages.push({ sender: '@you', text: input.value.trim() });
        saveRooms(rooms); render();
      };
    }

    render();
    canvas.appendChild(wrapper);
  }

  setInterval(() => {
    window.H06_BG.applySavedBg();
    const h1 = document.querySelector('h1, h2');
    const title = h1 ? h1.textContent : '';
    if (title.includes('Customize')) window.H06_BG.injectCustomizer();
    if (title.includes('Chat Hub')) injectChatHub();
  }, 400);
})();
