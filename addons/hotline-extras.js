(function() {
  const BG_KEY = 'hotline06_custom_bg';
  const NOTIF_KEY = 'hotline06_notifs';
  const FRIENDS_KEY = 'hotline06_friends';

  // 1. Force-apply background to every possible main wrapper
  function applySavedBg() {
    const saved = localStorage.getItem(BG_KEY);
    if (!saved) return;

    const candidates = [
      document.body,
      document.querySelector('main'),
      ...Array.from(document.querySelectorAll('div, section')).filter(el => {
        const bg = getComputedStyle(el).backgroundColor;
        return el.offsetWidth > window.innerWidth * 0.55 &&
               el.offsetHeight > 400 &&
               (bg === 'rgb(255, 255, 255)' || bg === 'rgb(247, 244, 250)' || bg === 'rgb(250, 248, 252)' || bg.includes('248'));
      })
    ];

    candidates.forEach(el => {
      if (!el) return;
      if (saved.startsWith('http') || saved.startsWith('data:')) {
        el.style.setProperty('background-image', `url("${saved}")`, 'important');
        el.style.setProperty('background-size', 'cover', 'important');
        el.style.setProperty('background-position', 'center', 'important');
        el.style.setProperty('background-attachment', 'fixed', 'important');
      } else {
        el.style.setProperty('background-image', 'none', 'important');
        el.style.setProperty('background-color', saved, 'important');
      }
    });
  }

  // 2. Sync PFP onto Feed Posts (replaces the letter circle with saved avatar image)
  function syncFeedAvatars() {
    const savedPfp = localStorage.getItem('hotline06_my_pfp') ||
                     Array.from(document.querySelectorAll('img')).find(img => img.src && (img.src.includes('avatar') || img.src.includes('storage')))?.src;
    if (savedPfp) localStorage.setItem('hotline06_my_pfp', savedPfp);
    if (!savedPfp) return;

    // Find circular letter avatars on feed posts and replace with image
    document.querySelectorAll('div, span').forEach(el => {
      if (el.children.length === 0 && el.textContent.trim().length === 1 && el.offsetWidth >= 32 && el.offsetWidth <= 56 && getComputedStyle(el).borderRadius.includes('50%')) {
        el.style.backgroundImage = `url("${savedPfp}")`;
        el.style.backgroundSize = 'cover';
        el.style.backgroundPosition = 'center';
        el.style.color = 'transparent';
      }
    });
  }

  window.H06_CORE = { applySavedBg, syncFeedAvatars, BG_KEY, NOTIF_KEY, FRIENDS_KEY };
})();
(function() {
  const { applySavedBg, syncFeedAvatars, BG_KEY, NOTIF_KEY, FRIENDS_KEY } = window.H06_CORE;

  function getNotifs() {
    return JSON.parse(localStorage.getItem(NOTIF_KEY) || '[{"id":"1","from":"@hotline06","text":"Welcome to Hotline06! Click to dismiss."}]');
  }
  function saveNotifs(list) { localStorage.setItem(NOTIF_KEY, JSON.stringify(list)); }

  function injectTopBar() {
    if (document.getElementById('h06-social-bar')) return;

    const bar = document.createElement('div');
    bar.id = 'h06-social-bar';
    bar.style.cssText = 'position:fixed;bottom:14px;right:16px;z-index:9999;display:flex;gap:8px;align-items:center;background:rgba(255,255,255,0.96);border:1px solid #d8c8e8;padding:8px 12px;border-radius:999px;box-shadow:0 4px 16px rgba(90,60,120,0.14);font-family:inherit;';

    bar.innerHTML = `
      <button id="h06-btn-bg" style="background:#fce7f2;color:#c93b7e;border:1px solid #f5b8d6;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:bold;cursor:pointer;">🎨 Wallpaper</button>
      <button id="h06-btn-search" style="background:#eef5ff;color:#2b6cb0;border:1px solid #bee3f8;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:bold;cursor:pointer;">🔍 Find Users</button>
      <button id="h06-btn-notif" style="background:#f5f0fa;color:#5b4670;border:1px solid #d8c8e8;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:bold;cursor:pointer;">🔔 Alerts (<span id="h06-notif-count">0</span>)</button>
    `;

    const popup = document.createElement('div');
    popup.id = 'h06-popup-panel';
    popup.style.cssText = 'display:none;position:fixed;bottom:64px;right:16px;z-index:9999;width:320px;background:#fff;border:1px solid #d8c8e8;border-radius:16px;padding:16px;box-shadow:0 8px 28px rgba(0,0,0,0.15);';

    document.body.appendChild(bar);
    document.body.appendChild(popup);

    function updateBadge() {
      document.getElementById('h06-notif-count').textContent = getNotifs().length;
    }
    updateBadge();

    // EXTRA WALLPAPER CUSTOMIZATION BUTTON
    bar.querySelector('#h06-btn-bg').onclick = () => {
      popup.style.display = popup.style.display === 'block' && popup.dataset.tab === 'bg' ? 'none' : 'block';
      popup.dataset.tab = 'bg';
      popup.innerHTML = `
        <div style="font-weight:bold;color:#4a3b59;margin-bottom:10px;font-size:14px;">✦ Customize Background</div>
        <div style="display:flex;gap:8px;margin-bottom:10px;align-items:center;">
          <button data-c="#f7f4fa" style="width:26px;height:26px;border-radius:50%;background:#f7f4fa;border:1px solid #ccc;cursor:pointer;"></button>
          <button data-c="#ffe6f2" style="width:26px;height:26px;border-radius:50%;background:#ffe6f2;border:1px solid #ccc;cursor:pointer;"></button>
          <button data-c="#e6f2ff" style="width:26px;height:26px;border-radius:50%;background:#e6f2ff;border:1px solid #ccc;cursor:pointer;"></button>
          <button data-c="#ebfae6" style="width:26px;height:26px;border-radius:50%;background:#ebfae6;border:1px solid #ccc;cursor:pointer;"></button>
          <input type="color" id="h06-wheel" style="width:30px;height:30px;border:none;cursor:pointer;">
        </div>
        <input id="h06-url-in" placeholder="Paste image or GIF URL..." style="width:100%;box-sizing:border-box;padding:7px;border:1px solid #d5c6e0;border-radius:8px;font-size:12px;margin-bottom:8px;">
        <div style="display:flex;gap:6px;">
          <button id="h06-set-btn" style="flex:1;padding:7px;background:#e65c9c;color:#fff;border:none;border-radius:8px;font-weight:bold;font-size:12px;cursor:pointer;">Apply Wallpaper</button>
          <button id="h06-rst-btn" style="padding:7px 10px;background:#eee;border:none;border-radius:8px;font-size:12px;cursor:pointer;">Reset</button>
        </div>
      `;
      popup.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { localStorage.setItem(BG_KEY, b.dataset.c); applySavedBg(); });
      popup.querySelector('#h06-wheel').oninput = e => { localStorage.setItem(BG_KEY, e.target.value); applySavedBg(); };
      popup.querySelector('#h06-set-btn').onclick = () => {
        const u = popup.querySelector('#h06-url-in').value.trim();
        if (u) { localStorage.setItem(BG_KEY, u); applySavedBg(); }
      };
      popup.querySelector('#h06-rst-btn').onclick = () => { localStorage.removeItem(BG_KEY); location.reload(); };
    };

    // SEARCH USERS & FRIEND REQUESTS BUTTON
    bar.querySelector('#h06-btn-search').onclick = () => {
      popup.style.display = popup.style.display === 'block' && popup.dataset.tab === 'search' ? 'none' : 'block';
      popup.dataset.tab = 'search';
      const friends = JSON.parse(localStorage.getItem(FRIENDS_KEY) || '[]');
      popup.innerHTML = `
        <div style="font-weight:bold;color:#4a3b59;margin-bottom:8px;font-size:14px;">🔍 Search Users & Friends</div>
        <div style="display:flex;gap:6px;margin-bottom:10px;">
          <input id="h06-user-q" placeholder="Type @username..." style="flex:1;padding:7px;border:1px solid #d5c6e0;border-radius:8px;font-size:12px;">
          <button id="h06-send-req" style="padding:7px 10px;background:#2b6cb0;color:#fff;border:none;border-radius:8px;font-size:12px;font-weight:bold;cursor:pointer;">+ Add</button>
        </div>
        <div style="font-size:11px;color:#777;margin-bottom:6px;">Sent Requests / Inner Circle:</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${friends.length ? friends.map(f => `<span style="background:#f3ebfa;color:#5b4670;padding:4px 8px;border-radius:8px;font-size:11px;">✦ ${f}</span>`).join('') : '<span style="font-size:11px;color:#aaa;">No requests sent yet</span>'}
        </div>
      `;
      popup.querySelector('#h06-send-req').onclick = () => {
        let user = popup.querySelector('#h06-user-q').value.trim();
        if (!user) return;
        if (!user.startsWith('@')) user = '@' + user;
        if (!friends.includes(user)) {
          friends.push(user);
          localStorage.setItem(FRIENDS_KEY, JSON.stringify(friends));
          const notifs = getNotifs();
          notifs.push({ id: Date.now().toString(), from: 'System', text: `Friend request sent to ${user}!` });
          saveNotifs(notifs);
          updateBadge();
        }
        bar.querySelector('#h06-btn-search').click();
        bar.querySelector('#h06-btn-search').click();
      };
    };

    // NOTIFICATIONS BUTTON (DELETES ON READ)
    bar.querySelector('#h06-btn-notif').onclick = () => {
      popup.style.display = popup.style.display === 'block' && popup.dataset.tab === 'notif' ? 'none' : 'block';
      popup.dataset.tab = 'notif';
      const list = getNotifs();
      popup.innerHTML = `
        <div style="font-weight:bold;color:#4a3b59;margin-bottom:8px;font-size:14px;">🔔 Notifications <span style="font-size:11px;font-weight:normal;color:#888;">(Click to read & delete)</span></div>
        <div style="display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto;">
          ${list.length ? list.map(n => `
            <div data-nid="${n.id}" style="padding:8px 10px;background:#fcf7ff;border:1px solid #eadcf5;border-radius:10px;font-size:12px;cursor:pointer;">
              <strong style="color:#e65c9c;">${n.from}:</strong> ${n.text}
            </div>
          `).join('') : '<div style="font-size:12px;color:#999;text-align:center;padding:12px;">All caught up! No unread alerts.</div>'}
        </div>
      `;
      // Delete notification as soon as it is clicked/read
      popup.querySelectorAll('[data-nid]').forEach(item => {
        item.onclick = () => {
          const remaining = getNotifs().filter(n => n.id !== item.dataset.nid);
          saveNotifs(remaining);
          updateBadge();
          item.remove();
          if (!remaining.length) popup.querySelector('div:last-child').innerHTML = '<div style="font-size:12px;color:#999;text-align:center;padding:12px;">All caught up! No unread alerts.</div>';
        };
      });
    };
  }

  setInterval(() => {
    injectTopBar();
    applySavedBg();
    syncFeedAvatars();
  }, 500);
})();
