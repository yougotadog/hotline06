/* Hotline06 — vanilla JS + Supabase v2 */
(() => {
  "use strict";

  const CONFIG = window.APP_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const state = {
    supabase: null, user: null, profile: null, view: "feed", feed: [],
    rooms: [], activeRoom: "Lobby", messages: [], subscriptions: [],
    profileCache: new Map(), countdownTimer: null, messageChannel: null
  };

  const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[ch]);
  const safeUrl = (value) => {
    try { const u = new URL(value); return ["https:","http:"].includes(u.protocol) ? u.href : ""; }
    catch { return ""; }
  };
  const notify = (message) => {
    const el = $("toast"); el.textContent = message; el.classList.remove("hidden");
    clearTimeout(notify.timer); notify.timer = setTimeout(() => el.classList.add("hidden"), 3600);
  };
  const fail = (error, context = "Something went wrong") => {
    console.error(context, error);
    notify(`${context}: ${error?.message || "Please try again."}`);
  };
  const requireClient = () => {
    if (!state.supabase) throw new Error("Supabase is not configured. Check config.js.");
    if (!state.user) throw new Error("Please sign in first.");
  };
  const sundayExpiry = () => {
    const now = new Date(), target = new Date(now);
    const days = (7 - now.getDay()) % 7;
    target.setDate(now.getDate() + days);
    target.setHours(23, 59, 0, 0);
    if (target <= now) target.setDate(target.getDate() + 7);
    return target.toISOString();
  };
  const expiryLabel = () => {
    const now = new Date(), target = new Date(sundayExpiry()), ms = target - now;
    const d = Math.floor(ms / 86400000), h = Math.floor(ms % 86400000 / 3600000);
    const m = Math.floor(ms % 3600000 / 60000), s = Math.floor(ms % 60000 / 1000);
    return `Sunday reset in ${d}d ${h}h ${m}m ${s}s`;
  };
  function startCountdown() {
    const update = () => { $("expiryCountdown").textContent = expiryLabel(); };
    update(); state.countdownTimer = setInterval(update, 1000);
  }

  async function uploadMedia(file) {
    if (!file) return "";
    const cloud = CONFIG.CLOUDINARY_CLOUD, preset = CONFIG.CLOUDINARY_PRESET;
    if (!cloud || !preset) throw new Error("Cloudinary settings are missing in config.js.");
    if (!/^image\/|^video\//.test(file.type)) throw new Error("Choose an image or video file.");
    if (file.size > 50 * 1024 * 1024) throw new Error("Files must be smaller than 50 MB.");
    const body = new FormData(); body.append("file", file); body.append("upload_preset", preset);
    const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/auto/upload`, { method:"POST", body });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || "Cloudinary upload failed.");
    let url = data.secure_url || "";
    if (data.resource_type === "image") url = url.replace("/upload/", "/upload/f_auto,q_auto/");
    return url;
  }

  function applyTheme(profile) {
    const root = document.documentElement;
    document.body.classList.remove("theme-glass","theme-solid","theme-terminal","theme-y2k");
    document.body.classList.add(`theme-${["glass","solid","terminal","y2k"].includes(profile?.card_style) ? profile.card_style : "glass"}`);
    root.style.setProperty("--pink", profile?.accent || "#ec4899");
    root.style.setProperty("--text", profile?.text_color || "#f4f4f8");
    document.body.style.fontFamily = profile?.font || "Inter,system-ui,sans-serif";
    document.body.style.background = profile?.bg_color || "#09090f";
    if (profile?.bg_url) {
      const url = safeUrl(profile.bg_url);
      if (url) document.body.style.backgroundImage = `linear-gradient(#09090f99,#09090fdd),url("${url}")`;
      document.body.style.backgroundSize = "cover"; document.body.style.backgroundAttachment = "fixed";
    } else document.body.style.backgroundImage = "";
  }

  async function signInOrSignUp(event) {
    event.preventDefault();
    const username = $("authUsername").value.trim().toLowerCase();
    const pin = $("authPin").value;
    if (!/^[a-z0-9_]{3,24}$/.test(username)) return notify("Username: 3–24 letters, numbers or underscores.");
    if (pin.length < 4) return notify("Your PIN must be at least 4 characters.");
    try {
      const db = state.supabase;
      const { data: existing, error } = await db.from("profiles").select("*").eq("username", username).maybeSingle();
      if (error) throw error;
      if (existing) {
        if (existing.pin !== pin) throw new Error("That PIN doesn't match this username.");
        state.profile = existing;
      } else {
        const { count, error: countError } = await db.from("profiles").select("username", { count:"exact", head:true });
        if (countError) throw countError;
        if ((count || 0) >= 30000) throw new Error("Hotline06 has reached its 30,000 profile limit.");
        const initial = { username, pin, pfp_url:"", banner_url:"", bg_url:"", bg_color:"#09090f",
          font:"Inter,system-ui,sans-serif", accent:"#ec4899", text_color:"#f4f4f8",
          card_style:"glass", bio:"", mood:"", music_url:"", friends:[], last_seen:new Date().toISOString() };
        const { data, error: insertError } = await db.from("profiles").insert(initial).select().single();
        if (insertError) throw insertError;
        state.profile = data;
      }
      state.user = username;
      await touchPresence();
      $("authModal").classList.remove("open");
      applyTheme(state.profile);
      await Promise.all([loadFeed(), loadRooms(), renderProfile(), renderFriends()]);
      subscribeRealtime();
      notify(`Welcome in, @${username} ✦`);
    } catch (error) { fail(error, "Sign-in failed"); }
  }

  async function touchPresence() {
    if (!state.user) return;
    const { error } = await state.supabase.from("profiles").update({ last_seen:new Date().toISOString() }).eq("username", state.user);
    if (error) console.warn("Presence update failed", error);
  }

  async function loadFeed() {
    requireClient();
    const { data, error } = await state.supabase.from("posts").select("*")
      .gt("expires_at", new Date().toISOString()).gte("report_count", 0).order("created_at", { ascending:false }).limit(100);
    if (error) throw error;
    state.feed = (data || []).filter(post => Number(post.report_count || 0) < 3);
    renderFeed();
  }

  async function getProfile(username) {
    if (state.profileCache.has(username)) return state.profileCache.get(username);
    const { data, error } = await state.supabase.from("profiles").select("*").eq("username", username).maybeSingle();
    if (error) throw error;
    if (data) state.profileCache.set(username, data);
    return data;
  }

  function avatar(profile, size = "") {
    const url = safeUrl(profile?.pfp_url);
    return `<img class="avatar ${size}" src="${url || ""}" alt="" onerror="this.style.display='none'">`;
  }

  function renderFeed() {
    const list = $("feedList");
    if (!state.feed.length) { list.innerHTML = '<div class="card empty">It’s quiet in here. Be the first to post something ✨</div>'; return; }
    list.innerHTML = state.feed.map(post => {
      const media = safeUrl(post.media_url);
      const mediaHtml = media ? (post.media_type === "video"
        ? `<video class="post-media" src="${escapeHtml(media)}" controls playsinline></video>`
        : `<img class="post-media" src="${escapeHtml(media)}" alt="Post attachment" loading="lazy">`) : "";
      return `<article class="card post"><div class="post-head"><div class="avatar">${escapeHtml(post.author.slice(0,1).toUpperCase())}</div><div><strong>@${escapeHtml(post.author)}</strong><div class="muted" style="font-size:12px">${new Date(post.created_at).toLocaleString()}</div></div><span style="margin-left:auto"></span><button class="btn secondary small" data-profile="${escapeHtml(post.author)}">Profile</button><button class="quiet" data-report-type="post" data-report-id="${post.id}" data-reported-user="${escapeHtml(post.author)}" title="Report">🚩</button></div><div class="post-copy">${escapeHtml(post.text || "")}</div>${mediaHtml}<div class="post-actions"><span class="muted">⏳ expires Sunday</span></div></article>`;
    }).join("");
  }

  async function publishPost() {
    requireClient();
    const text = $("postText").value.trim(), file = $("postMedia").files[0];
    if (!text && !file) return notify("Write something or attach a photo/video first.");
    try {
      const mediaUrl = file ? await uploadMedia(file) : "";
      const { error } = await state.supabase.from("posts").insert({
        author:state.user, text, media_url:mediaUrl, media_type:file?.type.startsWith("video/") ? "video" : (file ? "image" : ""),
        report_count:0, expires_at:sundayExpiry()
      });
      if (error) throw error;
      $("postText").value = ""; $("postMedia").value = "";
      await loadFeed(); await touchPresence(); notify("Posted ✦");
    } catch (error) { fail(error, "Could not publish"); }
  }

  function musicEmbed(raw) {
    const url = safeUrl(raw); if (!url) return "";
    try {
      const u = new URL(url), host = u.hostname.replace(/^www\./,"");
      if (host === "youtu.be" || host.endsWith("youtube.com")) {
        let id = "";
        if (host === "youtu.be") id = u.pathname.split("/")[1];
        else if (u.pathname === "/watch") id = u.searchParams.get("v");
        else if (/^\/(shorts|embed)\/[^/]+/.test(u.pathname)) id = u.pathname.split("/")[2];
        return id && /^[\w-]{6,}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : "";
      }
      if (host === "open.spotify.com") {
        const match = u.pathname.match(/^\/(track|playlist|album)\/([A-Za-z0-9]+)$/);
        return match ? `https://open.spotify.com/embed/${match[1]}/${match[2]}` : "";
      }
    } catch {}
    return "";
  }

  async function renderProfile(username = state.user) {
    if (!username) return;
    const own = username === state.user;
    const profile = own ? state.profile : await getProfile(username);
    if (!profile) return notify("That profile could not be found.");
    if (own) applyTheme(profile);
    const banner = safeUrl(profile.banner_url);
    const embed = musicEmbed(profile.music_url);
    const friends = Array.isArray(profile.friends) ? profile.friends : [];
    $("profileContent").innerHTML = `
      <section class="card">
        <div class="profile-banner" style="${banner ? `background-image:url('${escapeHtml(banner)}')` : ""}"></div>
        <div class="profile-head">${avatar(profile)}<div style="padding-bottom:8px"><h2 style="margin:0">@${escapeHtml(profile.username)}</h2><div class="muted">${escapeHtml(profile.mood || "just passing through ✦")}</div></div><span style="margin-left:auto"></span>
        ${own ? '<button class="btn secondary small" id="openCustomize">Edit page</button>' : `<button class="btn small" id="addFriendBtn">${friends.includes(state.user) ? "✓ Friends" : "+ Add Friend"}</button>`}
        <button class="quiet" data-report-type="profile" data-report-id="${escapeHtml(profile.username)}" data-reported-user="${escapeHtml(profile.username)}">🚩</button></div>
        <div class="profile-bio">${escapeHtml(profile.bio || "No bio yet.")}</div>
      </section>
      <div class="profile-grid">
        <section class="card"><h2>MP3 Deck <span style="color:var(--cyan)">♫</span></h2>${embed ? `<iframe class="music-frame" src="${escapeHtml(embed)}" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy" title="Music player"></iframe>` : '<p class="muted">Add a YouTube or Spotify link in Customize to put music here.</p>'}</section>
        <section class="card"><h2>Inner Circle / Friends</h2>${friends.length ? friends.map(f => `<div class="buddy"><span>@${escapeHtml(f)}</span><button class="btn secondary small" data-profile="${escapeHtml(f)}">Visit</button></div>`).join("") : '<p class="muted">No friends added yet.</p>'}</section>
      </div>`;
    $("profileContent").querySelector("#openCustomize")?.addEventListener("click", openCustomize);
    $("profileContent").querySelector("#addFriendBtn")?.addEventListener("click", () => addFriend(profile.username));
  }

  async function addFriend(username) {
    requireClient();
    if (username === state.user) return;
    try {
      const current = Array.isArray(state.profile.friends) ? state.profile.friends : [];
      if (current.includes(username)) return notify("Already in your Inner Circle.");
      const updated = [...current, username];
      const { data, error } = await state.supabase.from("profiles").update({ friends:updated }).eq("username", state.user).select().single();
      if (error) throw error;
      state.profile = data; state.profileCache.set(state.user, data);
      await renderProfile(username); await renderFriends(); notify(`@${username} added to your Inner Circle.`);
    } catch (error) { fail(error, "Could not add friend"); }
  }

  async function renderFriends() {
    const friends = Array.isArray(state.profile?.friends) ? state.profile.friends : [];
    $("friendPreview").innerHTML = friends.length ? friends.map(f => `<div class="buddy"><span>@${escapeHtml(f)}</span><button class="btn secondary small" data-profile="${escapeHtml(f)}">Visit</button></div>`).join("") : '<span class="muted">Your circle is waiting to happen.</span>';
  }

  async function openCustomize() {
    requireClient();
    const p = state.profile || {};
    $("bgColor").value = p.bg_color || "#09090f"; $("font").value = p.font || "Inter,system-ui,sans-serif";
    $("cardStyle").value = p.card_style || "glass"; $("accent").value = p.accent || "#ec4899";
    $("textColor").value = p.text_color || "#f4f4f8"; $("bio").value = p.bio || "";
    $("mood").value = p.mood || ""; $("musicUrl").value = p.music_url || "";
    $("customizeStatus").textContent = "";
    $("customizeModal").classList.add("open");
  }

  async function saveCustomize(event) {
    event.preventDefault(); requireClient();
    const status = $("customizeStatus"); status.textContent = "Uploading and saving…";
    try {
      const [pfp, banner, bg] = await Promise.all([
        uploadMedia($("pfpFile").files[0]), uploadMedia($("bannerFile").files[0]), uploadMedia($("bgFile").files[0])
      ]);
      const updates = {
        bg_color:$("bgColor").value.trim() || "#09090f", font:$("font").value,
        card_style:$("cardStyle").value, accent:$("accent").value, text_color:$("textColor").value,
        bio:$("bio").value.trim(), mood:$("mood").value.trim(), music_url:$("musicUrl").value.trim()
      };
      if (pfp) updates.pfp_url = pfp; if (banner) updates.banner_url = banner; if (bg) updates.bg_url = bg;
      if (updates.music_url && !musicEmbed(updates.music_url)) throw new Error("Use a valid YouTube video/Shorts or Spotify track, playlist or album link.");
      const { data, error } = await state.supabase.from("profiles").update(updates).eq("username", state.user).select().single();
      if (error) throw error;
      state.profile = data; state.profileCache.set(state.user, data); applyTheme(data);
      $("pfpFile").value = $("bannerFile").value = $("bgFile").value = "";
      $("customizeModal").classList.remove("open"); await renderProfile(); notify("Your page is updated ✨");
    } catch (error) { status.textContent = ""; fail(error, "Could not save customization"); }
  }

  function openReport(type, id, reportedUser) {
    $("reportType").value = type; $("reportId").value = id; $("reportedUser").value = reportedUser || "";
    $("reportModal").classList.add("open");
  }
  async function submitReport(event) {
    event.preventDefault(); requireClient();
    try {
      const type = $("reportType").value, id = $("reportId").value, reportedUser = $("reportedUser").value;
      const { error } = await state.supabase.from("reports").insert({
        target_type:type, target_id:String(id), reported_user:reportedUser,
        reported_by:state.user, reason:$("reportReason").value
      });
      if (error) throw error;
      if (type === "post") {
        const post = state.feed.find(p => String(p.id) === String(id));
        if (post) {
          const { error: updateError } = await state.supabase.from("posts").update({ report_count:Number(post.report_count || 0) + 1 }).eq("id", id);
          if (updateError) throw updateError;
          await loadFeed();
        }
      }
      $("reportModal").classList.remove("open"); notify("Report submitted. Thanks for looking out.");
    } catch (error) { fail(error, "Report failed"); }
  }

  async function loadRooms() {
    const { data, error } = await state.supabase.from("rooms").select("*").order("created_at");
    if (error) throw error;
    state.rooms = data || [];
    const defaults = [{id:"Lobby",name:"Lobby",is_group:true,members:[]},{id:"Night Owls",name:"Night Owls",is_group:true,members:[]}];
    for (const room of defaults) {
      if (!state.rooms.some(r => r.id === room.id)) {
        const { data: inserted, error: insertError } = await state.supabase.from("rooms").insert(room).select().maybeSingle();
        if (!insertError && inserted) state.rooms.push(inserted);
      }
    }
    state.rooms = state.rooms.filter(r => r.is_group ? (!r.members?.length || r.members.includes(state.user)) : r.members?.includes(state.user));
    if (!state.rooms.some(r => r.id === state.activeRoom)) state.activeRoom = "Lobby";
    renderChat();
  }

  async function openDm(username) {
    requireClient();
    const members = [state.user, username].sort();
    const id = `dm-${members[0]}--${members[1]}`;
    const { data: existing, error } = await state.supabase.from("rooms").select("*").eq("id", id).maybeSingle();
    if (error) return fail(error, "Could not open DM");
    if (!existing) {
      const { error: insertError } = await state.supabase.from("rooms").insert({ id, name:`@${username}`, is_group:false, members });
      if (insertError && !String(insertError.code).includes("23505")) return fail(insertError, "Could not create DM");
    }
    await loadRooms(); state.activeRoom = id; await loadMessages(); renderChat();
  }

  function renderChat() {
    const rooms = state.rooms.map(room => `<button class="room-btn ${room.id === state.activeRoom ? "active" : ""}" data-room="${escapeHtml(room.id)}">${room.is_group ? "▣" : "●"} ${escapeHtml(room.name)}</button>`).join("");
    $("chatContent").innerHTML = `<div class="row between" style="margin-bottom:12px"><div><div class="eyebrow">instant messages</div><h2 style="margin:2px 0">Buddy List</h2></div><div class="row"><button class="btn secondary small" id="newGroupBtn">+ Group</button><button class="btn secondary small" id="newDmBtn">+ DM</button></div></div>
      <div class="chat-shell"><aside class="buddy-panel"><div class="aim-title">Hotline06 Messenger</div><p style="font-size:11px;font-weight:bold">ROOMS & BUDDIES</p>${rooms || '<p>No rooms yet.</p>'}</aside>
      <section class="chat-main"><div class="aim-title" id="chatTitle">${escapeHtml(state.activeRoom)} — Instant Message</div><div class="row between" style="padding:6px 10px;background:#eef2f8"><span style="font-size:12px;color:#333">Messages vanish Sunday night</span><button class="btn secondary small" id="inviteBtn">+ Invite</button></div><div class="chat-log" id="chatLog"><div class="muted">Loading messages…</div></div>
      <form class="chat-compose" id="chatForm"><input id="chatInput" maxlength="2000" autocomplete="off" placeholder="Type a message…"><button type="submit">Send</button></form></section></div>`;
    $("newGroupBtn").addEventListener("click", () => $("groupModal").classList.add("open"));
    $("newDmBtn").addEventListener("click", () => {
      const username = prompt("Username to message:");
      if (username?.trim()) openDm(username.trim().toLowerCase());
    });
    $("inviteBtn").addEventListener("click", inviteToRoom);
    $("chatForm").addEventListener("submit", sendMessage);
    $("chatContent").querySelectorAll("[data-room]").forEach(btn => btn.addEventListener("click", async () => {
      state.activeRoom = btn.dataset.room; await loadMessages(); renderChat();
    }));
    loadMessages().catch(error => fail(error, "Could not load chat"));
  }

  async function loadMessages() {
    if (!state.user) return;
    const room = state.rooms.find(r => r.id === state.activeRoom);
    if (!room) return;
    const { data, error } = await state.supabase.from("messages").select("*").eq("room", state.activeRoom)
      .gt("expires_at", new Date().toISOString()).order("created_at", { ascending:true }).limit(300);
    if (error) throw error;
    state.messages = data || []; renderMessages();
  }

  function renderMessages() {
    const log = $("chatLog"); if (!log) return;
    log.innerHTML = state.messages.map(msg => `<div class="chat-line"><span class="${msg.sender === state.user ? "mine" : "other"}">${escapeHtml(msg.sender)}:</span> ${escapeHtml(msg.text)} <span style="color:#999;font-size:10px">${new Date(msg.created_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</span> <button data-report-type="message" data-report-id="${msg.id}" data-reported-user="${escapeHtml(msg.sender)}" style="border:0;background:none;color:#a33;font-size:11px" title="Report">🚩</button></div>`).join("") || '<div style="color:#888">No messages yet. Say hi 👋</div>';
    log.scrollTop = log.scrollHeight;
  }

  async function sendMessage(event) {
    event.preventDefault(); requireClient();
    const input = $("chatInput"), text = input.value.trim();
    if (!text) return;
    try {
      const { error } = await state.supabase.from("messages").insert({
        room:state.activeRoom, sender:state.user, text, expires_at:sundayExpiry()
      });
      if (error) throw error;
      input.value = ""; await loadMessages(); await touchPresence();
    } catch (error) { fail(error, "Message not sent"); }
  }

  async function createGroup(event) {
    event.preventDefault(); requireClient();
    const name = $("groupName").value.trim();
    const invited = $("groupMembers").value.split(",").map(x => x.trim().toLowerCase()).filter(x => /^[a-z0-9_]{3,24}$/.test(x));
    const members = [...new Set([state.user, ...invited])];
    if (members.length < 2) return notify("Invite at least one other username.");
    try {
      const id = `group-${crypto.randomUUID()}`;
      const { error } = await state.supabase.from("rooms").insert({ id, name, is_group:true, members });
      if (error) throw error;
      $("groupModal").classList.remove("open"); $("groupForm").reset();
      await loadRooms(); state.activeRoom = id; await loadMessages(); renderChat(); notify("Group chat created.");
    } catch (error) { fail(error, "Could not create group"); }
  }

  async function inviteToRoom() {
    const room = state.rooms.find(r => r.id === state.activeRoom);
    if (!room || !room.is_group) return notify("Invites are available in group chats only.");
    const username = prompt("Invite which username?");
    if (!username?.trim()) return;
    const invited = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(invited)) return notify("That username doesn't look right.");
    try {
      const members = [...new Set([...(room.members || []), invited])];
      const { error } = await state.supabase.from("rooms").update({ members }).eq("id", room.id);
      if (error) throw error;
      await loadRooms(); state.activeRoom = room.id; renderChat(); notify(`Invite added for @${invited}.`);
    } catch (error) { fail(error, "Could not invite user"); }
  }

  function subscribeRealtime() {
    state.subscriptions.forEach(channel => state.supabase.removeChannel(channel));
    state.subscriptions = [];
    const feedChannel = state.supabase.channel("hotline06-feed")
      .on("postgres_changes",{event:"*",schema:"public",table:"posts"},() => loadFeed().catch(e => console.warn(e)))
      .subscribe();
    const roomChannel = state.supabase.channel("hotline06-rooms")
      .on("postgres_changes",{event:"*",schema:"public",table:"rooms"},() => loadRooms().catch(e => console.warn(e)))
      .subscribe();
    const profileChannel = state.supabase.channel("hotline06-profiles")
      .on("postgres_changes",{event:"*",schema:"public",table:"profiles"},payload => {
        const row = payload.new;
        if (row?.username === state.user) { state.profile = row; applyTheme(row); }
        if (row?.username) state.profileCache.set(row.username,row);
        renderFriends().catch(() => {});
      }).subscribe();
    const messageChannel = state.supabase.channel("hotline06-messages")
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"messages",filter:`room=eq.${state.activeRoom}`},payload => {
        if (payload.new?.expires_at && new Date(payload.new.expires_at) > new Date()) {
          state.messages.push(payload.new); renderMessages();
        }
      }).subscribe();
    state.subscriptions.push(feedChannel,roomChannel,profileChannel,messageChannel);
  }

  function setView(view) {
    state.view = view;
    document.querySelectorAll(".view").forEach(el => el.classList.add("hidden"));
    $(`view-${view}`)?.classList.remove("hidden");
    document.querySelectorAll(".nav [data-view]").forEach(btn => btn.classList.toggle("active", btn.dataset.view === view));
    $("pageTitle").textContent = ({feed:"Home Feed",profile:"My Profile",chat:"Chat Hub"})[view] || "Hotline06";
    if (view === "profile") renderProfile().catch(e => fail(e, "Profile error"));
    if (view === "chat") loadRooms().catch(e => fail(e, "Chat error"));
  }

  function bindEvents() {
    $("authForm").addEventListener("submit", signInOrSignUp);
    $("publishBtn").addEventListener("click", publishPost);
    $("customizeNav").addEventListener("click", openCustomize);
    $("customizeForm").addEventListener("submit", saveCustomize);
    $("reportForm").addEventListener("submit", submitReport);
    $("groupForm").addEventListener("submit", createGroup);
    $("spotlightBtn").addEventListener("click", async () => { await renderProfile("miragotadog"); setView("profile"); });
    $("logoutBtn").addEventListener("click", () => {
      state.subscriptions.forEach(ch => state.supabase?.removeChannel(ch));
      state.subscriptions = []; state.user = null; state.profile = null; state.profileCache.clear();
      $("authModal").classList.add("open"); notify("You’re signed out.");
    });
    document.querySelectorAll("[data-close]").forEach(btn => btn.addEventListener("click", () => $(btn.dataset.close).classList.remove("open")));
    document.addEventListener("click", event => {
      const profileBtn = event.target.closest("[data-profile]");
      if (profileBtn) { renderProfile(profileBtn.dataset.profile).then(() => setView("profile")).catch(e => fail(e,"Profile error")); return; }
      const reportBtn = event.target.closest("[data-report-type]");
      if (reportBtn) openReport(reportBtn.dataset.reportType,reportBtn.dataset.reportId,reportBtn.dataset.reportedUser);
    });
    document.querySelectorAll(".nav [data-view]").forEach(btn => btn.addEventListener("click", () => setView(btn.dataset.view)));
  }

  function initialize() {
    bindEvents(); startCountdown();
    const taskClock = $("taskClock");
    if (taskClock) setInterval(() => { taskClock.textContent = "♡ " + new Date().toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"}); }, 15000);
    const url = CONFIG.SUPABASE_URL, key = CONFIG.SUPABASE_ANON_KEY;
    if (window.supabase?.createClient && url && key) {
      state.supabase = window.supabase.createClient(url,key);
    } else {
      notify("Supabase config missing. Add SUPABASE_URL and SUPABASE_ANON_KEY to config.js.");
    }
    $("authModal").classList.add("open");
    // A local session hint is only for convenience, never an authentication credential.
    const remembered = sessionStorage.getItem("hotline06_username");
    if (remembered) $("authUsername").value = remembered;
    $("authForm").addEventListener("submit", () => {
      setTimeout(() => { if (state.user) sessionStorage.setItem("hotline06_username",state.user); }, 500);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once:true });
  } else {
    initialize();
  }
})();
