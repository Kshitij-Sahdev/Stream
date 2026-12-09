document.addEventListener("DOMContentLoaded", () => {
  const grid = document.getElementById("library-grid");
  const loading = document.getElementById("library-loading");
  const empty = document.getElementById("library-empty");
  const alertBox = document.getElementById("library-alert");
  const countChip = document.getElementById("video-count-chip");
  const searchInput = document.getElementById("search-input");

  let allVideos = [];
  let pollTimer = null;

  function showAlert(msg) {
    if (alertBox) {
      alertBox.textContent = msg;
      alertBox.classList.remove("hidden");
    }
  }

  function hideAlert() {
    if (alertBox) alertBox.classList.add("hidden");
  }

  function formatDuration(sec) {
    if (!sec || sec <= 0) return null;
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  }

  function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return (bytes / Math.pow(1024, i)).toFixed(i > 0 ? 1 : 0) + " " + units[i];
  }

  function escapeHtml(str) {
    const d = document.createElement("div");
    d.textContent = str;
    return d.innerHTML;
  }

  async function copyToClipboard(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
      const originalHTML = btn.innerHTML;
      btn.innerHTML = "Copied!";
      btn.style.color = "var(--ready)";
      setTimeout(() => {
        btn.innerHTML = originalHTML;
        btn.style.color = "";
      }, 1600);
    } catch {
      // fallback
    }
  }

  async function deleteVideo(id, title) {
    if (!confirm(`Delete "${title}"? This permanently removes all transcoded HLS stream segments.`)) return;
    try {
      const res = await fetch("/api/videos/" + id, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || "Delete failed");
      }
      fetchVideos();
    } catch (err) {
      showAlert(err.message);
    }
  }

  function buildCard(v, index) {
    const card = document.createElement("div");
    card.className = "video-card";
    card.style.animationDelay = (index * 40) + "ms";

    const dur = formatDuration(v.duration_seconds);
    const size = formatBytes(v.file_size);
    const res = v.width && v.height ? `${v.width}×${v.height}` : null;
    const isReady = v.status === "READY";
    const isFailed = v.status === "FAILED";
    const isProcessing = v.status === "PROCESSING" || v.status === "QUEUED";

    const href = isReady ? "/watch/" + v.id : "#";
    const clickable = isReady ? "" : ' style="pointer-events:none;cursor:default;"';

    let actionHTML;
    if (isReady) {
      actionHTML = `
        <a href="/watch/${v.id}" class="btn btn-primary btn-sm">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21"/></svg>
          Watch
        </a>
      `;
    } else if (isFailed) {
      actionHTML = `<a href="/jobs" class="btn btn-ghost btn-sm">Diagnostics</a>`;
    } else {
      actionHTML = `<span class="badge badge-${v.status}">${v.status}</span>`;
    }

    const hlsUrl = window.location.origin + "/stream/" + v.id + "/master.m3u8";

    card.innerHTML = `
      <a href="${href}"${clickable} class="video-card-thumb">
        <div class="thumb-bg">
          <div class="thumb-pattern"></div>
          <div class="thumb-play-icon">
            <svg viewBox="0 0 24 24"><polygon points="6 3 20 12 6 21"/></svg>
          </div>
        </div>
        <span class="badge badge-${v.status} card-badge">${v.status}</span>
        ${dur ? `<span class="card-duration">${dur}</span>` : ""}
      </a>
      <div class="video-card-body">
        <div class="video-card-title" title="${escapeHtml(v.title || "Untitled")}">${escapeHtml(v.title || "Untitled")}</div>
        <div class="video-card-meta">
          <span>${size}</span>
          ${res ? `<span class="sep">·</span><span>${res}</span>` : ""}
          ${v.video_codec ? `<span class="sep">·</span><span>${escapeHtml(v.video_codec)}</span>` : ""}
        </div>
        <div class="video-card-actions">
          <div style="display:flex;align-items:center;gap:6px;">
            ${actionHTML}
            ${isReady ? `
              <button class="btn btn-ghost btn-sm btn-copy-hls" data-url="${hlsUrl}" title="Copy HLS Stream URL (.m3u8)">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                .m3u8
              </button>
            ` : ""}
          </div>
          <button class="btn-icon danger btn-delete" data-id="${v.id}" data-title="${escapeHtml(v.title || "Untitled")}" aria-label="Delete video">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      </div>
    `;

    const copyBtn = card.querySelector(".btn-copy-hls");
    if (copyBtn) {
      copyBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        copyToClipboard(copyBtn.dataset.url, copyBtn);
      });
    }

    card.querySelector(".btn-delete").addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const btn = e.currentTarget;
      deleteVideo(btn.dataset.id, btn.dataset.title);
    });

    return card;
  }

  function renderList(videos) {
    if (!videos.length) {
      empty.classList.remove("hidden");
      grid.classList.add("hidden");
      return;
    }

    empty.classList.add("hidden");
    grid.classList.remove("hidden");
    grid.innerHTML = "";

    videos.forEach((v, i) => {
      grid.appendChild(buildCard(v, i));
    });
  }

  function filterVideos() {
    const q = (searchInput?.value || "").toLowerCase().trim();
    if (!q) {
      renderList(allVideos);
      return;
    }
    const filtered = allVideos.filter(v => (v.title || "").toLowerCase().includes(q));
    renderList(filtered);
  }

  if (searchInput) {
    searchInput.addEventListener("input", filterVideos);
  }

  async function fetchVideos() {
    try {
      const res = await fetch("/api/videos");
      if (!res.ok) throw new Error("Failed to load library (HTTP " + res.status + ")");
      allVideos = await res.json();

      if (loading) loading.classList.add("hidden");
      hideAlert();

      if (countChip) {
        countChip.textContent = allVideos.length;
      }

      filterVideos();

      const hasPending = allVideos.some(v => v.status === "QUEUED" || v.status === "PROCESSING");
      if (hasPending && !pollTimer) {
        pollTimer = setTimeout(() => {
          pollTimer = null;
          fetchVideos();
        }, 3000);
      }
    } catch (err) {
      if (loading) loading.classList.add("hidden");
      showAlert(err.message);
    }
  }

  fetchVideos();
});
