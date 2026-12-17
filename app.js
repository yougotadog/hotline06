const CFG = window.APP_CONFIG || {};
const MAX_USERS = 30000;
const sb = (CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY)
  ? window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY)
  : null;

let loggedInUser = localStorage.getItem('h06_user') || '';
let viewedUser = loggedInUser || 'guest';
let activeRoom = 'global-lobby';
let myFriends = [];

let currentProfile = {
  username: 'guest',
  pfp_url: 'https://dicebear.com',
  banner_url: '',
  bg_url: '',
  bg_color: '#09090f',
  font: "'Inter', sans-serif",
  accent: '#ec4899',
  text_color: '#f4f4f5',
  card_style: 'glass',
  bio: 'Sign in to customize your banner, background, font, colors, bio, and YouTube/Spotify track!',
  mood: 'nostalgic 📟',
  music_url: '',
  friends: []
};

let rooms = [
  { id: 'global-lobby', name: '🌐 Lobby', is_group: true, members: [] },
  { id: 'night-owls', name: '🌙 Night Owls', is_group: true, members: [] }
];
let messages = [];
let posts = [];

function showTab(name) {
  ['feed', 'profile', 'chat'].forEach(t => {
    const view = document.getElementById('tab-' + t);
    const nav = document.getElementById('nav-' + t);
    if (view) view.classList.toggle('hidden', t !== name);
    if (nav) nav.classList.toggle('active', t === name);
  });
}

function openModal(id) {
  if (id === 'editModal') {
    document.getElementById('inBgColor').value = currentProfile.bg_color || '#09090f';
    document.getElementById('inFont').value = currentProfile.font || "'Inter', sans-serif";
    document.getElementById('inCardStyle').value = currentProfile.card_style || 'glass';
    document.getElementById('inAccent').value = currentProfile.accent || '#ec4899';
    document.getElementById('inTextColor').value = currentProfile.text_color || '#f4f4f5';
    document.getElementById('inBio').value = currentProfile.bio || '';
    document.getElementById('inMood').value = currentProfile.mood || '';
    document.getElementById('inMusicUrl').value = currentProfile.music_url || '';
  }
  const el = document.getElementById(id);
  if (el) el.classList.remove('hidden');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('hidden');
}

function getLocalSunday2359() {
  const now = new Date();
  const sun = new Date(now);
  sun.setDate(now.getDate() + ((7 - now.getDay()) % 7));
  sun.setHours(23, 59, 0, 0);
  if (sun <= now) sun.setDate(sun.getDate() + 7);
  return sun;
}

function updateTimer() {
  const el = document.getElementById('wipeTimer');
  if (!el) return;
  const diff = getLocalSunday2359() - new Date();
  el.textContent = 'WIPE: ' + Math.floor(diff / 86400000) + 'd ' + Math.floor((diff / 3600000) % 24) + 'h';
}
setInterval(updateTimer, 30000);
updateTimer();
function renderMusic(url) {
  const box = document.getElementById('musicBox');
  if (!box) return;
  if (!url) {
    box.textContent = 'No track linked. Paste a YouTube or Spotify link in Customize!';
    return;
  }
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  if (yt) {
    box.innerHTML = '<iframe style="width:100%;height:152px;border:0;border-radius:6px;" src="https://youtube.com' + yt[1] + '" allow="autoplay; encrypted-media" allowfullscreen></iframe>';
    return;
  }
  const sp = url.match(/open\.spotify\.com\/(track|playlist|album)\/([a-zA-Z0-9]+)/);
  if (sp) {
    box.innerHTML = '<iframe style="width:100%;height:152px;border:0;border-radius:6px;" src="https://spotify.com' + sp[1] + '/' + sp[2] + '?utm_source=generator&theme=0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe>';
    return;
  }
  box.textContent = 'Paste a valid YouTube or Spotify track link.';
}

async function uploadMedia(file) {
  if (!CFG.CLOUDINARY_CLOUD || !CFG.CLOUDINARY_PRESET) return URL.createObjectURL(file);
  const fd = new FormData();
  fd.append('file', file);
  fd.append('upload_preset', CFG.CLOUDINARY_PRESET);
  const endpoint = 'https://cloudinary.com' + CFG.CLOUDINARY_CLOUD + '/auto/upload';
  const res = await fetch(endpoint, { method: 'POST', body: fd });
  const data = await res.json();
  if (!data.secure_url) {
    alert('Upload failed: ' + (data.error?.message || 'Check Cloudinary preset'));
    return '';
  }
  return data.secure_url.replace('/upload/', '/upload/f_auto,q_auto/');
}

async function handleAuth() {
  const username = document.getElementById('loginUser').value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  const pin = document.getElementById('loginPin').value.trim();
  if (!username || !pin) return alert('Enter both username and PIN.');
  if (sb) {
    const { data: ex } = await sb.from('profiles').select('*').eq('username', username).single();
    if (ex) {
      if (ex.pin !== pin) return alert('Wrong PIN.');
      await sb.from('profiles').update({ last_seen: new Date().toISOString() }).eq('username', username);
      currentProfile = ex;
    } else {
      const { count } = await sb.from('profiles').select('*', { count: 'exact', head: true });
      if (count >= MAX_USERS) return alert('Hotline06 lines full (30,000/30,000).');
      const np = {
        ...currentProfile,
        username,
        pin,
        pfp_url: 'https://dicebear.com' + username,
        last_seen: new Date().toISOString()
      };
      const { error } = await sb.from('profiles').insert(np);
      if (error) return alert('Error creating profile: ' + error.message);
      currentProfile = np;
    }
  }
  loggedInUser = username;
  viewedUser = username;
  myFriends = currentProfile.friends || [];
  localStorage.setItem('h06_user', username);
  updateNav();
  applyProfile(currentProfile);
  closeModal('authModal');
  if (sb) loadRooms();
}

function updateNav() {
  if (!loggedInUser) return;
  document.getElementById('authBtn').textContent = '@' + loggedInUser;
  document.getElementById('nav-edit').classList.remove('hidden');
  const isMe = viewedUser === loggedInUser;
  document.getElementById('profileEditBtn').classList.toggle('hidden', !isMe);
  document.getElementById('backMyProfBtn').classList.toggle('hidden', isMe);
  document.getElementById('addFriendBtn').classList.toggle('hidden', isMe);
  document.getElementById('dmUserBtn').classList.toggle('hidden', isMe);
  if (!isMe) {
    const isFriend = myFriends.includes(viewedUser);
    document.getElementById('addFriendBtn').textContent = isFriend ? '✓ Friends' : '+ Add Friend';
  }
}

function openMyProfile() {
  if (loggedInUser) loadProfile(loggedInUser);
  else showTab('profile');
}

async function loadProfile(username) {
  viewedUser = username;
  showTab('profile');
  if (sb) {
    const { data } = await sb.from('profiles').select('*').eq('username', username).single();
    if (data) {
      currentProfile = data;
      if (username === loggedInUser) myFriends = data.friends || [];
      applyProfile(data);
    }
  }
  updateNav();
}
function applyProfile(p) {
  document.documentElement.style.setProperty('--bg', p.bg_url ? "url('" + p.bg_url + "')" : (p.bg_color || '#09090f'));
  document.documentElement.style.setProperty('--accent', p.accent || '#ec4899');
  document.documentElement.style.setProperty('--txt', p.text_color || '#f4f4f5');
  document.documentElement.style.setProperty('--font', p.font || "'Inter', sans-serif");

  document.getElementById('profileCard').className = 'card theme-' + (p.card_style || 'glass');
  document.getElementById('friendsCard').className = 'card theme-' + (p.card_style || 'glass');

  const banner = document.getElementById('uiBanner');
  banner.style.backgroundImage = p.banner_url ? "url('" + p.banner_url + "')" : 'linear-gradient(90deg, #311042, #111827)';

  document.getElementById('uiHandle').textContent = '@' + p.username;
  document.getElementById('uiPfp').src = p.pfp_url || ('https://dicebear.com' + p.username);
  document.getElementById('uiBio').textContent = p.bio || '';
  document.getElementById('uiMood').textContent = p.mood || '';
  renderMusic(p.music_url);

  const fList = p.friends || [];
  document.getElementById('friendsGrid').innerHTML = fList.length
    ? fList.map(f => `<button onclick="loadProfile('${f}')" class="btn-ghost" style="font-size:12px;">@${f}</button>`).join('')
    : '<span style="font-size:12px; color:#71717a;">No friends added yet.</span>';
}

async function toggleFriend() {
  if (!loggedInUser) return openModal('authModal');
  if (myFriends.includes(viewedUser)) myFriends = myFriends.filter(f => f !== viewedUser);
  else myFriends.push(viewedUser);

  if (sb) {
    const { error } = await sb.from('profiles').update({ friends: myFriends }).eq('username', loggedInUser);
    if (error) return alert('Could not update friends: ' + error.message);
  }
  updateNav();
}

function startDmWithViewed() {
  if (!loggedInUser) return openModal('authModal');
  const id = 'dm-' + [loggedInUser, viewedUser].sort().join('--');
  if (!rooms.some(r => r.id === id)) {
    rooms.push({ id, name: '🔒 @' + viewedUser, is_group: false, members: [loggedInUser, viewedUser] });
  }
  activeRoom = id;
  showTab('chat');
  renderRooms();
  renderChat();
}

async function saveProfile() {
  if (!loggedInUser) return alert('Please sign in first.');
  const btn = document.getElementById('saveBtn');
  btn.textContent = 'Saving & Syncing...';

  let pfp_url = currentProfile.pfp_url;
  if (document.getElementById('inPfpFile').files[0]) {
    const up = await uploadMedia(document.getElementById('inPfpFile').files[0]);
    if (up) pfp_url = up;
  }

  let banner_url = currentProfile.banner_url || '';
  if (document.getElementById('inBannerFile').files[0]) {
    const up = await uploadMedia(document.getElementById('inBannerFile').files[0]);
    if (up) banner_url = up;
  }

  let bg_url = currentProfile.bg_url || '';
  const newBgColor = document.getElementById('inBgColor').value.trim();
  if (document.getElementById('inBgFile').files[0]) {
    const up = await uploadMedia(document.getElementById('inBgFile').files[0]);
    if (up) bg_url = up;
  } else if (newBgColor && newBgColor !== currentProfile.bg_color) {
    bg_url = '';
  }

  const updates = {
    pfp_url, banner_url, bg_url,
    bg_color: newBgColor || currentProfile.bg_color || '#09090f',
    font: document.getElementById('inFont').value,
    card_style: document.getElementById('inCardStyle').value,
    accent: document.getElementById('inAccent').value,
    text_color: document.getElementById('inTextColor').value,
    bio: document.getElementById('inBio').value,
    mood: document.getElementById('inMood').value,
    music_url: document.getElementById('inMusicUrl').value.trim(),
    last_seen: new Date().toISOString()
  };

  if (sb) {
    const { error } = await sb.from('profiles').update(updates).eq('username', loggedInUser);
    if (error) {
      btn.textContent = 'Save & Sync Devices';
      return alert('Save failed: ' + error.message);
    }
  }

  currentProfile = { ...currentProfile, ...updates };
  applyProfile(currentProfile);
  btn.textContent = 'Save & Sync Devices';
  closeModal('editModal');
}

async function publishPost() {
  if (!loggedInUser) return openModal('authModal');
  const text = document.getElementById('postText').value.trim();
  const file = document.getElementById('postFile').files[0];
  if (!text && !file) return;
  const btn = document.getElementById('postBtn');
  btn.textContent = 'Uploading...';
  let media_url = '', media_type = '';
  if (file) {
    media_type = file.type.startsWith('video') ? 'video' : 'image';
    media_url = await uploadMedia(file);
  }
  const post = { author: loggedInUser, text, media_url, media_type, report_count: 0, expires_at: getLocalSunday2359().toISOString() };
  if (sb) {
    const { error } = await sb.from('posts').insert(post);
    if (error) alert('Post failed: ' + error.message);
    await sb.from('profiles').update({ last_seen: new Date().toISOString() }).eq('username', loggedInUser);
  } else {
    posts.unshift({ ...post, id: Date.now() });
    renderFeed();
  }
  document.getElementById('postText').value = '';
  document.getElementById('postFile').value = '';
  document.getElementById('fileLabel').textContent = '';
  btn.textContent = 'Drop Bulletin ↗';
}

function renderFeed() {
  const now = new Date();
  const list = posts.filter(p => (p.report_count || 0) < 3 && (!p.expires_at || new Date(p.expires_at) > now));
  document.getElementById('feedList').innerHTML = list.length ? list.map(p => `
    <div class="card theme-glass">
      <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:8px;">
        <button onclick="loadProfile('${p.author}')" style="background:none; color:var(--accent); font-weight:700;">@${p.author}</button>
        <button onclick="reportItem('post', '${p.id}', '${p.author}')" style="background:none; color:#71717a; font-size:11px;">🚩 Report</button>
      </div>
      ${p.text ? `<p style="font-size:14px; line-height:1.5; white-space:pre-line; margin-bottom:8px;">${p.text}</p>` : ''}
      ${p.media_url && p.media_type === 'image' ? `<img src="${p.media_url}" loading="lazy" style="width:100%; max-height:360px; object-fit:cover; border-radius:10px;" />` : ''}
      ${p.media_url && p.media_type === 'video' ? `<video src="${p.media_url}" preload="metadata" controls style="width:100%; max-height:360px; border-radius:10px;"></video>` : ''}
    </div>
  `).join('') : '<div class="card theme-glass" style="text-align:center; color:#71717a; font-size:12px;">No bulletins yet this week. Drop the first one!</div>';
}

async function reportItem(type, id, user) {
  const reason = prompt('Report @' + user + '? Enter reason:');
  if (!reason || !sb) return;
  await sb.from('reports').insert({ target_type: type, target_id: String(id), reported_user: user, reported_by: loggedInUser || 'anon', reason });
  if (type === 'post') {
    const p = posts.find(x => String(x.id) === String(id));
    if (p) {
      p.report_count = (p.report_count || 0) + 1;
      await sb.from('posts').update({ report_count: p.report_count }).eq('id', p.id);
      renderFeed();
    }
  }
  alert('Reported. Items with 3+ reports auto-hide.');
}

function renderRooms() {
  document.getElementById('roomList').innerHTML = rooms.map(r => `
    <button onclick="activeRoom='${r.id}'; document.getElementById('aimRoomTitle').textContent='💬 Instant Message — ${r.name}'; renderRooms(); renderChat();"
      style="text-align:left; padding:5px 6px; border-radius:3px; font-size:12px; background:${activeRoom === r.id ? '#316ac5' : 'transparent'}; color:${activeRoom === r.id ? '#fff' : '#000'}; font-weight:${activeRoom === r.id ? 'bold' : 'normal'};">
      ${r.name}
    </button>
  `).join('');
}

async function createGroupChat() {
  if (!loggedInUser) return openModal('authModal');
  const raw = prompt('Enter @username for a Private DM, OR a Group Name followed by usernames (e.g. "Crew: alex, luna"):');
  if (!raw) return;
  if (raw.startsWith('@')) {
    const partner = raw.slice(1).toLowerCase().replace(/[^a-z0-9_]/g, '');
    const id = 'dm-' + [loggedInUser, partner].sort().join('--');
    if (!rooms.some(r => r.id === id)) rooms.push({ id, name: '🔒 @' + partner, is_group: false, members: [loggedInUser, partner] });
    activeRoom = id;
  } else {
    const parts = raw.split(':');
    const gName = parts[0].trim();
    const invited = parts[1] ? parts[1].split(',').map(u => u.trim().toLowerCase().replace(/[^a-z0-9_]/g, '')).filter(Boolean) : [];
    const members = Array.from(new Set([loggedInUser, ...invited]));
    const id = 'grp-' + Date.now();
    const roomObj = { id, name: '👥 ' + gName, is_group: true, members };
    rooms.push(roomObj);
    activeRoom = id;
    if (sb) await sb.from('rooms').insert(roomObj);
  }
  renderRooms(); renderChat();
}

async function inviteToGroup() {
  if (!loggedInUser) return openModal('authModal');
  const current = rooms.find(r => r.id === activeRoom);
  if (!current || !current.is_group || current.id === 'global-lobby' || current.id === 'night-owls') {
    return alert('Create a custom group chat first using "+ New Group / DM" to invite people!');
  }
  const userToAdd = prompt('Enter the username to add to this group chat:');
  if (!userToAdd) return;
  const clean = userToAdd.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  const updatedMembers = Array.from(new Set([...(current.members || []), clean]));
  current.members = updatedMembers;
  if (sb) await sb.from('rooms').update({ members: updatedMembers }).eq('id', current.id);
  alert('Added @' + clean + ' to ' + current.name + '!');
}

function renderChat() {
  const now = new Date();
  const box = document.getElementById('chatBox');
  const list = messages.filter(m => m.room === activeRoom && (!m.expires_at || new Date(m.expires_at) > now));
  box.innerHTML = list.map(m => `
    <div style="margin-bottom:6px; line-height:1.4;">
      <button onclick="loadProfile('${m.sender}')" style="background:none; font-weight:bold; color:${m.sender === loggedInUser ? '#cc0000' : '#0000cc'};">${m.sender}:</button>
      <span>${m.text}</span>
    </div>
  `).join('');
  box.scrollTop = box.scrollHeight;
}

async function sendChat(e) {
  e.preventDefault();
  if (!loggedInUser) return openModal('authModal');
  const inp = document.getElementById('chatInput');
  const text = inp.value.trim();
  if (!text) return;
  const msg = { room: activeRoom, sender: loggedInUser, text, expires_at: getLocalSunday2359().toISOString() };
  inp.value = '';
  if (sb) {
    await sb.from('messages').insert(msg);
    await sb.from('profiles').update({ last_seen: new Date().toISOString() }).eq('username', loggedInUser);
  } else { messages.push({ ...msg, id: Date.now() }); renderChat(); }
}

async function loadRooms() {
  if (!sb || !loggedInUser) return;
  const { data: dbRooms } = await sb.from('rooms').select('*').contains('members', [loggedInUser]);
  if (dbRooms) {
    dbRooms.forEach(r => { if (!rooms.some(x => x.id === r.id)) rooms.push(r); });
    renderRooms();
  }
}

async function init() {
  updateNav(); renderRooms(); renderFeed();
  if (!sb) return;
  const { count } = await sb.from('profiles').select('*', { count: 'exact', head: true });
  document.getElementById('userCount').textContent = (count || 0).toLocaleString() + ' / 30k';
  if (loggedInUser) { await loadProfile(loggedInUser); await loadRooms(); }
  const now = new Date().toISOString();
  const { data: p } = await sb.from('posts').select('*').gt('expires_at', now).order('id', { ascending: false });
  if (p) { posts = p; renderFeed(); }
  const { data: m } = await sb.from('messages').select('*').gt('expires_at', now).order('id', { ascending: true });
  if (m) {
    messages = m;
    if (loggedInUser) {
      m.forEach(x => {
        if (x.room.startsWith('dm-') && x.room.includes(loggedInUser) && !rooms.some(r => r.id === x.room)) {
          const partner = x.room.replace('dm-', '').split('--').find(u => u !== loggedInUser) || 'buddy';
          rooms.push({ id: x.room, name: '🔒 @' + partner, is_group: false, members: [loggedInUser, partner] });
        }
      });
    }
    renderRooms(); renderChat();
  }
  sb.channel('h06-sync')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, pl => {
      if (pl.new.username === viewedUser) { currentProfile = pl.new; applyProfile(pl.new); }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms' }, pl => {
      if (loggedInUser && pl.new.members?.includes(loggedInUser) && !rooms.some(r => r.id === pl.new.id)) {
        rooms.push(pl.new); renderRooms();
      }
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'posts' }, pl => {
      posts.unshift(pl.new); renderFeed();
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, pl => {
      const x = pl.new;
      if (x.room.startsWith('dm-') && x.room.includes(loggedInUser) && !rooms.some(r => r.id === x.room)) {
        const partner = x.room.replace('dm-', '').split('--').find(u => u !== loggedInUser) || 'buddy';
        rooms.push({ id: x.room, name: '🔒 @' + partner, is_group: false, members: [loggedInUser, partner] }); renderRooms();
      }
      messages.push(x); renderChat();
    }).subscribe();
}
init();
