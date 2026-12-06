// 1. PASTE YOUR GOOGLE SHEET ID AND GOOGLE FORM LINK HERE
const SHEET_ID = "1Oo5MTM8-L9guQsf4Yawboz9crOUMUnsI9ywGs5LHL88";
const GOOGLE_FORM_URL = "https://forms.gle/mZVc2SnYGg7fti8J9";

document.getElementById("submit-btn").href = GOOGLE_FORM_URL;
const SHEET_URL = `https://opensheet.elk.sh/1Oo5MTM8-L9guQsf4Yawboz9crOUMUnsI9ywGs5LHL88/Songs`;

let allSongs = [];
let currentTab = "4k";

function calculatePoints(rank, totalInCategory, customPoints) {
  if (customPoints && !isNaN(parseInt(customPoints, 10))) {
    return parseInt(customPoints, 10);
  }

  const maxPts = 350;
  const minPts = 15;

  if (totalInCategory <= 1) return maxPts;

  const progress = (rank - 1) / (totalInCategory - 1);
  const score = minPts + (maxPts - minPts) * Math.pow(1 - progress, 2.2);

  return Math.round(score);
}

function parseVideos(videoString) {
  if (!videoString || !videoString.trim()) return [];
  return videoString.split(",").map(entry => {
    const parts = entry.split("|");
    return {
      player: (parts[0] || "Unknown").trim(),
      url: (parts[1] || "#").trim()
    };
  });
}

async function loadData() {
  const container = document.getElementById("content-area");
  try {
    const response = await fetch(SHEET_URL);
    const rows = await response.json();

    const categoryCounts = {};
    rows.forEach(row => {
      const cat = (row.Category || "").toLowerCase().trim();
      if (cat) categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    });

    allSongs = rows.map(row => {
      const cat = (row.Category || "").toLowerCase().trim();
      const rank = parseInt(row.Rank, 10) || 999;
      const total = categoryCounts[cat] || 1;

      return {
        category: cat,
        rank: rank,
        keys: (row.Keys || "?K").trim(),
        name: (row.Name || "Unnamed Song").trim(),
        charter: (row.Charter || "Unknown").trim(),
        notes: (row.Notes || "").trim(),
        modUrl: (row.ModUrl || "").trim(),
        points: calculatePoints(rank, total, row.CustomPoints),
        videos: parseVideos(row.Videos)
      };
    });

    render();
  } catch (err) {
    container.innerHTML = `<p>Could not load Google Sheet. Make sure sharing is set to "Anyone with the link" and the tab is named "Songs".</p>`;
  }
}

function render() {
  const container = document.getElementById("content-area");
  container.innerHTML = "";

  if (currentTab === "players") {
    renderLeaderboard(container);
    return;
  }

  const filtered = allSongs
    .filter(s => s.category === currentTab)
    .sort((a, b) => a.rank - b.rank);

  if (filtered.length === 0) {
    container.innerHTML = `<p>No songs added to this category yet.</p>`;
    return;
  }

  filtered.forEach(song => {
    const modButton = song.modUrl
      ? `<a href="${song.modUrl}" target="_blank" rel="noopener noreferrer" class="btn-link mod-btn">Download Mod</a>`
      : `<span class="btn-link unreleased-tag">Unreleased / Private</span>`;

    const videoLinks = song.videos.length > 0
      ? song.videos.map(v => `<a href="${v.url}" target="_blank" rel="noopener noreferrer">▶ ${v.player}</a>`).join("")
      : `<span>No verified clears yet</span>`;

    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <div class="card-header">
        <h2>#${song.rank} — ${song.name}</h2>
        <div class="badges">
          <span class="badge key-badge">${song.keys}</span>
          <span class="badge pts-badge">${song.points} pts</span>
        </div>
      </div>
      <div class="meta"><strong>Charter:</strong> ${song.charter}</div>
      <p>${song.notes}</p>
      <div class="links-row">${modButton}</div>
      <div class="video-list"><strong>Completions:</strong> ${videoLinks}</div>
    `;
    container.appendChild(card);
  });
}

function renderLeaderboard(container) {
  const playerMap = {};

  allSongs.forEach(song => {
    song.videos.forEach(v => {
      if (!playerMap[v.player]) {
        playerMap[v.player] = { name: v.player, points: 0, clears: [] };
      }
      const songLabel = `${song.name} (${song.keys})`;
      if (!playerMap[v.player].clears.includes(songLabel)) {
        playerMap[v.player].points += song.points;
        playerMap[v.player].clears.push(songLabel);
      }
    });
  });

  const sortedPlayers = Object.values(playerMap).sort((a, b) => b.points - a.points);

  if (sortedPlayers.length === 0) {
    container.innerHTML = `<p>No player completions recorded yet.</p>`;
    return;
  }

  sortedPlayers.forEach((player, index) => {
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <div class="card-header">
        <h2>#${index + 1} — ${player.name}</h2>
        <div class="badges">
          <span class="badge pts-badge">${player.points} pts</span>
        </div>
      </div>
      <div class="meta"><strong>Completed (${player.clears.length}):</strong> ${player.clears.join(", ")}</div>
    `;
    container.appendChild(card);
  });
}

document.querySelectorAll(".tab-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentTab = btn.dataset.tab;
    render();
  });
});

loadData();
