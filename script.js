const SUPABASE_URL = "https://clcuilhoyrhsaazlrxmp.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_kwhMIHNRIUhDcAQDL-mxWw_Smj-l4R8";

const SHEET_ID = "1Oo5MTM8-L9guQsf4Yawboz9crOUMUnsI9ywGs5LHL88";
const SHEET_URL = `https://elk.sh{SHEET_ID}/Songs`;

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let allSongs = [];
let dbCompletions = [];
let currentUser = null;
let currentProfile = null;
let currentTab = "4k";
let isSignUpMode = false;
let selectedSongForSubmit = "";

function calculatePoints(rank, totalInCategory, stars, customPoints) {
  if (customPoints && !isNaN(parseInt(customPoints, 10))) {
    return parseInt(customPoints, 10);
  }
  const starBase = { 1: 50, 2: 100, 3: 175, 4: 275, 5: 400, 6: 600 };
  const base = starBase[stars] || 50;
  if (totalInCategory <= 1) return base;
  const progress = (rank - 1) / (totalInCategory - 1);
  return Math.round(base * (1 + 0.5 * Math.pow(1 - progress, 2)));
}

function parseSheetVideos(videoString) {
  if (!videoString || !videoString.trim()) return [];
  return videoString.split(",").map(entry => {
    const parts = entry.split("|");
    return {
      player: (parts[0] || "Unknown").trim(),
      url: (parts[1] || "#").trim()
    };
  });
}

async function init() {
  const { data: { session } } = await sb.auth.getSession();
  if (session) await setLoggedInUser(session.user);
  await refreshAllData();
}

async function setLoggedInUser(user) {
  currentUser = user;
  const { data } = await sb.from("profiles").select("*").eq("id", user.id).single();
  currentProfile = data;

  const authArea = document.getElementById("auth-area");
  if (currentProfile) {
    authArea.innerHTML = `
      <span class="user-pill">👤 <strong>${currentProfile.username}</strong></span>
      <button id="logout-btn" class="btn-link unreleased-tag">Log Out</button>
    `;
    document.getElementById("logout-btn").onclick = async () => {
      await sb.auth.signOut();
      location.reload();
    };
    if (currentProfile.is_mod) {
      document.getElementById("mod-tab-btn").classList.remove("hidden");
    }
  }
}

async function refreshAllData() {
  const container = document.getElementById("content-area");
  try {
    const [sheetRes, compRes] = await Promise.all([
      fetch(SHEET_URL),
      sb.from("completions").select("*, profiles(username)")
    ]);

    const rows = await sheetRes.json();
    dbCompletions = compRes.data || [];

    const categoryCounts = {};
    rows.forEach(row => {
      const cat = (row.Category || "").toLowerCase().trim();
      if (cat) categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    });

    allSongs = rows.map(row => {
      const cat = (row.Category || "").toLowerCase().trim();
      const rank = parseInt(row.Rank, 10) || 999;
      const total = categoryCounts[cat] || 1;
      const stars = Math.min(6, Math.max(1, parseInt(row.Stars, 10) || 1));
      const name = (row.Name || "Unnamed Song").trim();

      const sheetVideos = parseSheetVideos(row.Videos);
      const approvedDbVideos = dbCompletions
        .filter(c => c.song_name === name && c.status === "approved")
        .map(c => ({ player: c.profiles?.username || "Player", url: c.video_url }));

      return {
        category: cat,
        rank,
        stars,
        keys: (row.Keys || "?K").trim(),
        name,
        charter: (row.Charter || "Unknown").trim(),
        notes: (row.Notes || "").trim(),
        modUrl: (row.ModUrl || "").trim(),
        points: calculatePoints(rank, total, stars, row.CustomPoints),
        videos: [...sheetVideos, ...approvedDbVideos]
      };
    });

    render();
  } catch (err) {
    container.innerHTML = `<p>Error loading data. Make sure Supabase URL/Key are pasted and Google Sheet sharing is public.</p>`;
  }
}

function render() {
  const container = document.getElementById("content-area");
  container.innerHTML = "";

  if (currentTab === "players") return renderLeaderboard(container);
  if (currentTab === "mod") return renderModQueue(container);

  const filtered = allSongs
    .filter(s => s.category === currentTab)
    .sort((a, b) => a.rank - b.rank);

  if (filtered.length === 0) {
    container.innerHTML = `<p>No songs added to this category yet.</p>`;
    return;
  }

  filtered.forEach(song => {
    const myUsername = currentProfile?.username?.toLowerCase();

    const isCompletedByMe = myUsername && (
      song.videos.some(v => v.player.toLowerCase() === myUsername) ||
      dbCompletions.some(c => c.song_name === song.name && c.user_id === currentUser?.id && c.status === "approved")
    );

    const isPendingByMe = currentUser && dbCompletions.some(
      c => c.song_name === song.name && c.user_id === currentUser.id && c.status === "pending"
    );

    const modButton = song.modUrl
      ? `<a href="${song.modUrl}" target="_blank" rel="noopener noreferrer" class="btn-link mod-btn">Download Mod</a>`
      : `<span class="btn-link unreleased-tag">Unreleased / Private</span>`;

    let actionButton = "";
    if (isCompletedByMe) {
      actionButton = `<span class="btn-link completed-tag">✔ Completed</span>`;
    } else if (isPendingByMe) {
      actionButton = `<span class="btn-link pending-tag">⏳ Pending Approval</span>`;
    } else if (currentUser) {
      actionButton = `<button class="btn-link quick-add-btn" data-song="${song.name}">+ Submit Completion</button>`;
    }

    const videoLinks = song.videos.length > 0
      ? song.videos.map(v => `<a href="${v.url}" target="_blank" rel="noopener noreferrer">▶ ${v.player}</a>`).join("")
      : `<span>No verified clears yet</span>`;

    const card = document.createElement("div");
    card.className = `card ${isCompletedByMe ? "completed-card" : ""}`;
    card.innerHTML = `
      <div class="card-header">
        <h2>#${song.rank} — ${song.name}</h2>
        <div class="badges">
          <span class="badge star-badge star-${song.stars}">${song.stars}★</span>
          <span class="badge key-badge">${song.keys}</span>
          <span class="badge pts-badge">${song.points} pts</span>
        </div>
      </div>
      <div class="meta"><strong>Charter:</strong> ${song.charter}</div>
      <p>${song.notes}</p>
      <div class="links-row">
        ${modButton}
        ${actionButton}
      </div>
      <div class="video-list"><strong>Completions:</strong> ${videoLinks}</div>
    `;
    container.appendChild(card);
  });

  document.querySelectorAll(".quick-add-btn").forEach(btn => {
    btn.onclick = () => {
      selectedSongForSubmit = btn.dataset.song;
      document.getElementById("submit-song-label").textContent = `Song: ${selectedSongForSubmit}`;
      document.getElementById("submit-video-url").value = "";
      document.getElementById("submit-error").textContent = "";
      document.getElementById("submit-modal").classList.remove("hidden");
    };
  });
}

function renderLeaderboard(container) {
  const playerMap = {};
  allSongs.forEach(song => {
    song.videos.forEach(v => {
      if (!playerMap[v.player]) playerMap[v.player] = { name: v.player, points: 0, clears: [] };
      const label = `${song.name} [${song.stars}★ ${song.keys}]`;
      if (!playerMap[v.player].clears.includes(label)) {
        playerMap[v.player].points += song.points;
        playerMap[v.player].clears.push(label);
      }
    });
  });

  const sorted = Object.values(playerMap).sort((a, b) => b.points - a.points);
  if (sorted.length === 0) {
    container.innerHTML = `<p>No player completions recorded yet.</p>`;
    return;
  }

  sorted.forEach((p, i) => {
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <div class="card-header">
        <h2>#${i + 1} — ${p.name}</h2>
        <span class="badge pts-badge">${p.points} pts</span>
      </div>
      <div class="meta"><strong>Completed (${p.clears.length}):</strong> ${p.clears.join(", ")}</div>
    `;
    container.appendChild(card);
  });
}

function renderModQueue(container) {
  const pending = dbCompletions.filter(c => c.status === "pending");
  if (pending.length === 0) {
    container.innerHTML = `<p>No pending completion submissions right now!</p>`;
    return;
  }

  pending.forEach(item => {
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <div class="card-header">
        <h2>${item.song_name}</h2>
        <span class="badge pending-tag">By ${item.profiles?.username || "User"}</span>
      </div>
      <p><a href="${item.video_url}" target="_blank" style="color:#58a6ff;">▶ Watch Proof Video</a></p>
      <div class="links-row">
        <button class="btn-link completed-tag mod-decide" data-id="${item.id}" data-status="approved">✔ Approve</button>
        <button class="btn-link mod-btn mod-decide" data-id="${item.id}" data-status="rejected">✖ Reject</button>
      </div>
    `;
    container.appendChild(card);
  });

  document.querySelectorAll(".mod-decide").forEach(btn => {
    btn.onclick = async () => {
      await sb.from("completions").update({ status: btn.dataset.status }).eq("id", btn.dataset.id);
      await refreshAllData();
    };
  });
}

document.getElementById("open-auth-btn").onclick = () => {
  document.getElementById("auth-error").textContent = "";
  document.getElementById("auth-modal").classList.remove("hidden");
};
document.getElementById("auth-close-btn").onclick = () => document.getElementById("auth-modal").classList.add("hidden");
document.getElementById("close-submit-btn").onclick = () => document.getElementById("submit-modal").classList.add("hidden");

document.getElementById("auth-toggle-btn").onclick = () => {
  isSignUpMode = !isSignUpMode;
  document.getElementById("auth-title").textContent = isSignUpMode ? "Create Account" : "Log In";
  document.getElementById("auth-username").classList.toggle("hidden", !isSignUpMode);
document.getElementById("auth-toggle-btn").textContent = isSignUpMode ? "Already have an account? Log In" : "Need an account? Sign Up";
};
document.getElementById("auth-submit-btn").onclick = async () => {
const email = document.getElementById("auth-email").value.trim();
const password = document.getElementById("auth-password").value;
const username = document.getElementById("auth-username").value.trim();
const errEl = document.getElementById("auth-error");
errEl.textContent = "";
if (isSignUpMode) {
if (!username) return (errEl.textContent = "Please enter a username.");
const { data, error } = await sb.auth.signUp({ email, password });
if (error) return (errEl.textContent = error.message);
await sb.from("profiles").insert({ id: data.user.id, username });
location.reload();
} else {
const { error } = await sb.auth.signInWithPassword({ email, password });
if (error) return (errEl.textContent = error.message);
location.reload();
}
};
document.getElementById("confirm-submit-btn").onclick = async () => {
const url = document.getElementById("submit-video-url").value.trim();
const errEl = document.getElementById("submit-error");
if (!url.startsWith("http")) return (errEl.textContent = "Please paste a valid YouTube URL.");
const { error } = await sb.from("completions").insert({
user_id: currentUser.id,
song_name: selectedSongForSubmit,
video_url: url
});
if (error) return (errEl.textContent = error.message);
document.getElementById("submit-modal").classList.add("hidden");
await refreshAllData();
};
document.querySelectorAll(".tab-btn").forEach(btn => {
btn.onclick = () => {
document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
btn.classList.add("active");
currentTab = btn.dataset.tab;
render();
};
});
init();
