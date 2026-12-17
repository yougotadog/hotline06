const SUPABASE_URL = 'https://kvuudvopveswqbrotyer.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_kj9tE4ErnZYdnG4rr9ntMg_XwYLT3Re';
const CLOUDINARY_CLOUD = 'v8brh6zk';
const CLOUDINARY_PRESET = 'hotline06_media';
const MAX_USERS = 30000;
const sb = (SUPABASE_URL && SUPABASE_ANON_KEY)
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

// =========================================================================
// 2. TAB SWITCHER & STATE
// =========================================================================
let loggedInUser = localStorage.getItem('h06_user') || '';
let viewedUser = loggedInUser || 'guest';
let activeRoom = 'global-lobby';

function switchTab(tabName) {
  ['profile', 'feed', 'chat'].forEach(t => {
    document.getElementById(`view-${t}`).classList.toggle('hidden', t !== tabName);
    const btn = document.getElementById(`tabBtn-${t}`);
    if (t === tabName) {
      btn.classList.add('accent-border', 'accent-text');
      btn.classList.remove('border-transparent', 'opacity-60');
    } else {
      btn.classList.remove('accent-border', 'accent-text');
      btn.classList.add('border-transparent', 'opacity-60');
    }
  });
}

let currentProfile = {
  username: 'guest',
  pfp_url: 'https://dicebear.com',
  bg_url: '',
  bg_color: 'radial-gradient(circle at top left, #2e1065, #09090b 65%)',
  font: "'Inter', sans-serif",
  accent: '#e879f9',
  bio: 'Sign in to customize your background, font, color, bio, and YouTube/Spotify track!',
  mood: 'nostalgic 📟',
  music_url: ''
};

let rooms = [
  { id: 'global-lobby', label: '🌐 Lobby' },
  { id: 'night-owls', label: '🌙 Night Owls' }
];
let messages = [];
let posts = [];

// =========================================================================
// 3. LOCAL SUNDAY 23:59 EXPIRATION & COUNTDOWN
// =========================================================================
function getLocalSunday2359() {
  const now = new Date();
  const daysUntilSunday = (7 - now.getDay()) % 7;
  const sunday = new Date(now);
  sunday.setDate(now.getDate() + daysUntilSunday);
  sunday.setHours(23, 59, 0, 0);
  if (sunday <= now) sunday.setDate(sunday.getDate() + 7);
  return sunday;
}

function updateWipeTimer() {
  const diff = getLocalSunday2359() - new Date();
  const d = Math.floor(diff / (1000 * 60 * 60 * 24));
  const h = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const m = Math.floor((diff / (1000 * 60)) % 60);
  document.getElementById('wipeCountdown').textContent = `WIPE: ${d}d ${h}h ${m}m`;
}
setInterval(updateWipeTimer, 30000);
updateWipeTimer();

// =========================================================================
// 4. YOUTUBE / SPOTIFY STREAM PARSER
// =========================================================================
function renderMusicPlayer(url) {
  const box = document.getElementById('musicEmbedContainer');
  if (!url) {
    box.innerHTML = 'No song linked yet.';
    return;
  }

  const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  if (ytMatch) {
    box.innerHTML = `<iframe class="w-full h-full rounded" src="https://youtube.com{ytMatch[1]}" frameborder="0" allow="autoplay; encrypted-media" allowfullscreen></iframe>`;
    return;
  }

  const spMatch = url.match(/open\.spotify\.com\/(track|playlist|album)\/([a-zA-Z0-9]+)/);
  if (spMatch) {
    box.innerHTML = `<iframe class="w-full h-full rounded" src="https://spotify.com{spMatch[1]}/${spMatch[2]}?theme=0" frameborder="0" allow="encrypted-media"></iframe>`;
    return;
  }

  box.innerHTML = 'Paste a valid YouTube or Spotify link.';
}

// =========================================================================
// 5. CLOUDINARY UPLOAD + BANDWIDTH OPTIMIZER
// =========================================================================
function optimizeCloudinaryUrl(url) {
  if (!url || !url.includes('https://cloudinary.com')) return url;
  return url.replace('/upload/', '/upload/f_auto,q_auto/');
}

async function uploadMedia(file) {
  if (!CLOUDINARY_CLOUD || !CLOUDINARY_PRESET) return URL.createObjectURL(file);
  const fd = new FormData();
  fd.append('file', file);
  fd.append('upload_preset', CLOUDINARY_PRESET);
  const res = await fetch(`https://cloudinary.com{CLOUDINARY_CLOUD}/auto/upload`, {
    method: 'POST',
    body: fd
  });
  const data = await res.json();
  return optimizeCloudinaryUrl(data.secure_url);
}
// =========================================================================
// 6. AUTHENTICATION (USERNAME + SECRET PIN) & 30,000 USER CAP
// =========================================================================
async function handleAuth() {
  const username = document.getElementById('loginUser').value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  const pin = document.getElementById('loginPin').value.trim();
  if (!username || !pin) return alert('Enter both a username and a secret PIN.');

  if (sb) {
    const { data: existing } = await sb.from('profiles').select('*').eq('username', username).single();
    if (existing) {
      if (existing.pin !== pin) return alert('Incorrect PIN for this Hotline06 line.');
      await sb.from('profiles').update({ last_seen: new Date().toISOString() }).eq('username', username);
      currentProfile = existing;
    } else {
      const { count } = await sb.from('profiles').select('*', { count: 'exact', head: true });
      if (count >= MAX_USERS) {
        return alert(`HOTLINE06 LINES FULL (${MAX_USERS.toLocaleString()}/${MAX_USERS.toLocaleString()}). Check back soon!`);
      }
      const newProf = {
        ...currentProfile,
        username,
        pin,
        pfp_url: `https://dicebear.com{username}`,
        last_seen: new Date().toISOString()
      };
      await sb.from('profiles').insert(newProf);
      currentProfile = newProf;
    }
  }

  loggedInUser = username;
  viewedUser = username;
  localStorage.setItem('h06_user', username);
  updateAuthUI();
  applyProfile(currentProfile);
  closeModal('authModal');
}

function updateAuthUI() {
  if (loggedInUser) {
    document.getElementById('authBtn').textContent = `@${loggedInUser}`;
    document.getElementById('editPageBtn').classList.toggle('hidden', viewedUser !== loggedInUser);
    document.getElementById('backMyProfBtn').classList.toggle('hidden', viewedUser === loggedInUser);
  }
}

async function viewProfile(username) {
  viewedUser = username;
  switchTab('profile');
  if (sb) {
    const { data } = await sb.from('profiles').select('*').eq('username', username).single();
    if (data) {
      currentProfile = data;
      applyProfile(data);
    }
  }
  updateAuthUI();
}

function returnToMyProfile() {
  if (loggedInUser) viewProfile(loggedInUser);
}

function applyProfile(p) {
  const bg = p.bg_url ? `url('${p.bg_url}')` : p.bg_color;
  document.documentElement.style.setProperty('--bg-style', bg);
  document.documentElement.style.setProperty('--accent-color', p.accent);
  document.documentElement.style.setProperty('--font-style', p.font);

  document.getElementById('uiHandle').textContent = `@${p.username}`;
  document.getElementById('uiPfp').src = p.pfp_url;
  document.getElementById('uiBio').textContent = p.bio;
  document.getElementById('uiMood').textContent = p.mood;
  renderMusicPlayer(p.music_url);
}

async function saveProfile() {
  if (!loggedInUser) return;
  const btn = document.getElementById('saveBtn');
  btn.textContent = 'Uploading & Syncing...';

  let pfp_url = currentProfile.pfp_url;
  const pfpFile = document.getElementById('inPfpFile').files[0];
  if (pfpFile) pfp_url = await uploadMedia(pfpFile);

  let bg_url = currentProfile.bg_url;
  const bgFile = document.getElementById('inBgFile').files[0];
  if (bgFile) bg_url = await uploadMedia(bgFile);
  else if (document.getElementById('inBgColor').value.trim() !== currentProfile.bg_color) bg_url = '';

  const updated = {
    username: loggedInUser,
    pfp_url,
    bg_url,
    bg_color: document.getElementById('inBgColor').value.trim() || currentProfile.bg_color,
    font: document.getElementById('inFont').value,
    accent: document.getElementById('inAccent').value,
    bio: document.getElementById('inBio').value,
    mood: document.getElementById('inMood').value,
    music_url: document.getElementById('inMusicUrl').value.trim(),
    last_seen: new Date().toISOString()
  };

  currentProfile = { ...currentProfile, ...updated };
  applyProfile(currentProfile);

  if (sb) await sb.from('profiles').update(updated).eq('username', loggedInUser);
  btn.textContent = 'Save & Sync Devices';
  closeModal('editModal');
}
// =========================================================================
// 7. WEEKLY FEED POSTS & REPORT SYSTEM
// =========================================================================
function updateFileLabel() {
  const f = document.getElementById('postFile').files[0];
  document.getElementById('fileLabel').textContent = f ? f.name : '';
}

async function publishPost() {
  if (!loggedInUser) return openModal('authModal');
  const text = document.getElementById('postText').value.trim();
  const file = document.getElementById('postFile').files[0];
  if (!text && !file) return;

  const btn = document.getElementById('postBtn');
  btn.textContent = 'Uploading...';

  let media_url = '';
  let media_type = '';
  if (file) {
    media_type = file.type.startsWith('video') ? 'video' : 'image';
    media_url = await uploadMedia(file);
  }

  const post = {
    author: loggedInUser,
    text,
    media_url,
    media_type,
    report_count: 0,
    expires_at: getLocalSunday2359().toISOString()
  };

  if (sb) {
    await sb.from('posts').insert(post);
    await sb.from('profiles').update({ last_seen: new Date().toISOString() }).eq('username', loggedInUser);
  } else {
    posts.unshift({ ...post, id: Date.now() });
    renderFeed();
  }

  document.getElementById('postText').value = '';
  document.getElementById('postFile').value = '';
  document.getElementById('fileLabel').textContent = '';
  btn.textContent = 'Post';
}

function renderFeed() {
  const now = new Date();
  const visiblePosts = posts.filter(p => (p.report_count || 0) < 3 && (!p.expires_at || new Date(p.expires_at) > now));

  document.getElementById('feedList').innerHTML = visiblePosts.map(p => `
    <article class="glass rounded-2xl p-4 space-y-3">
      <div class="flex items-center justify-between text-xs">
        <button onclick="viewProfile('${p.author}')" class="font-bold accent-text hover:underline">@${p.author}</button>
        <button onclick="reportItem('post', '${p.id}', '${p.author}')" title="Report Post" class="opacity-40 hover:opacity-100">🚩 Report</button>
      </div>
      ${p.text ? `<p class="text-sm leading-relaxed whitespace-pre-line">${p.text}</p>` : ''}
      ${p.media_url && p.media_type === 'image' ? `<img src="${p.media_url}" loading="lazy" class="rounded-xl w-full max-h-80 object-cover border border-white/10" />` : ''}
      ${p.media_url && p.media_type === 'video' ? `<video src="${p.media_url}" preload="metadata" controls class="rounded-xl w-full max-h-80 border border-white/10"></video>` : ''}
    </article>
  `).join('');
}

async function reportItem(targetType, targetId, reportedUser) {
  const reason = prompt(`Report @${reportedUser}'s ${targetType}? Enter reason:`);
  if (!reason) return;

  if (sb) {
    await sb.from('reports').insert({
      target_type: targetType,
      target_id: String(targetId),
      reported_user: reportedUser,
      reported_by: loggedInUser || 'anonymous',
      reason
    });
    if (targetType === 'post') {
      const targetPost = posts.find(p => String(p.id) === String(targetId));
      if (targetPost) {
        const nextCount = (targetPost.report_count || 0) + 1;
        await sb.from('posts').update({ report_count: nextCount }).eq('id', targetPost.id);
        targetPost.report_count = nextCount;
        renderFeed();
      }
    }
  }
  alert('Report submitted. Content with 3+ reports is automatically hidden.');
}

// =========================================================================
// 8. PRIVATE & GROUP CHAT
// =========================================================================
function renderRooms() {
  document.getElementById('roomTabs').innerHTML = rooms.map(r => `
    <button onclick="switchRoom('${r.id}')"
      class="px-2.5 py-1 rounded-lg whitespace-nowrap transition ${activeRoom === r.id ? 'accent-bg text-zinc-950 font-bold' : 'bg-white/5 hover:bg-white/10'}">
      ${r.label}
    </button>
  `).join('');
}

function switchRoom(id) {
  activeRoom = id;
  renderRooms();
  renderChat();
}

function createChatRoom() {
  if (!loggedInUser) return openModal('authModal');
  const input = prompt('Enter @username for a Private DM, or a Group Chat name:');
  if (!input) return;

  let id, label;
  if (input.startsWith('@')) {
    const otherUser = input.slice(1).toLowerCase().replace(/[^a-z0-9_]/g, '');
    id = 'dm-' + [loggedInUser, otherUser].sort().join('--');
    label = `🔒 @${otherUser}`;
  } else {
    id = 'grp-' + input.toLowerCase().replace(/[^a-z0-9]/g, '-');
    label = `👥 ${input}`;
  }

  if (!rooms.some(r => r.id === id)) rooms.push({ id, label });
  switchRoom(id);
}

function renderChat() {
  const now = new Date();
  const box = document.getElementById('chatMessages');
  const roomMsgs = messages.filter(m => m.room === activeRoom && (!m.expires_at || new Date(m.expires_at) > now));

  box.innerHTML = roomMsgs.map(m => {
    const mine = m.sender === loggedInUser;
    return `
      <div class="flex flex-col ${mine ? 'items-end' : 'items-start'}">
        <div class="flex items-center gap-1.5 text-[10px] opacity-60 mb-0.5">
          <button onclick="viewProfile('${m.sender}')" class="hover:underline">@${m.sender}</button>
          ${!mine ? `<button onclick="reportItem('message', '${m.id}', '${m.sender}')" class="hover:opacity-100">🚩</button>` : ''}
        </div>
        <div class="px-3 py-1.5 rounded-xl max-w-[85%] ${mine ? 'accent-bg text-zinc-950 font-medium' : 'bg-white/10'}">
          ${m.text}
        </div>
      </div>
    `;
  }).join('');
  box.scrollTop = box.scrollHeight;
}

async function sendChat(e) {
  e.preventDefault();
  if (!loggedInUser) return openModal('authModal');
  const input = document.getElementById('chatInput');
  const text = input.value.trim();
  if (!text) return;

  const msg = {
    room: activeRoom,
    sender: loggedInUser,
    text,
    expires_at: getLocalSunday2359().toISOString()
  };
  input.value = '';

  if (sb) {
    await sb.from('messages').insert(msg);
    await sb.from('profiles').update({ last_seen: new Date().toISOString() }).eq('username', loggedInUser);
  } else {
    messages.push({ ...msg, id: Date.now() });
    renderChat();
  }
}

// =========================================================================
// 9. REALTIME MULTI-DEVICE SYNC & BOOT
// =========================================================================
async function init() {
  updateAuthUI();
  renderRooms();

  if (!sb) return;

  const { count } = await sb.from('profiles').select('*', { count: 'exact', head: true });
  document.getElementById('userCountBadge').textContent = `${(count || 0).toLocaleString()} / 30k`;

  if (loggedInUser) await viewProfile(loggedInUser);

  const nowIso = new Date().toISOString();
  const { data: dbPosts } = await sb.from('posts').select('*').gt('expires_at', nowIso).order('id', { ascending: false });
  if (dbPosts) { posts = dbPosts; renderFeed(); }

  const { data: dbMsgs } = await sb.from('messages').select('*').gt('expires_at', nowIso).order('id', { ascending: true });
  if (dbMsgs) { messages = dbMsgs; renderChat(); }

  if (loggedInUser) {
    dbMsgs?.forEach(m => {
      if (m.room.startsWith('dm-') && m.room.includes(loggedInUser) && !rooms.some(r => r.id === m.room)) {
        const partner = m.room.replace('dm-', '').split('--').find(u => u !== loggedInUser) || 'friend';
        rooms.push({ id: m.room, label: `🔒 @${partner}` });
      }
    });
    renderRooms();
  }

  sb.channel('hotline06-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, payload => {
      if (payload.new.username === viewedUser) {
        currentProfile = payload.new;
        applyProfile(currentProfile);
      }
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'posts' }, payload => {
      posts.unshift(payload.new);
      renderFeed();
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, payload => {
      const m = payload.new;
      if (m.room.startsWith('dm-') && m.room.includes(loggedInUser) && !rooms.some(r => r.id === m.room)) {
        const partner = m.room.replace('dm-', '').split('--').find(u => u !== loggedInUser) || 'friend';
        rooms.push({ id: m.room, label: `🔒 @${partner}` });
        renderRooms();
      }
      messages.push(m);
      renderChat();
    })
    .subscribe();
}

function openModal(id) {
  if (id === 'editModal') {
    document.getElementById('inBgColor').value = currentProfile.bg_color;
    document.getElementById('inFont').value = currentProfile.font;
    document.getElementById('inAccent').value = currentProfile.accent;
    document.getElementById('inBio').value = currentProfile.bio;
    document.getElementById('inMood').value = currentProfile.mood;
    document.getElementById('inMusicUrl').value = currentProfile.music_url;
  }
  document.getElementById(id).classList.replace('hidden', 'flex');
}

function closeModal(id) {
  document.getElementById(id).classList.replace('flex', 'hidden');
}

init();
