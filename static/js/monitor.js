document.addEventListener("DOMContentLoaded", () => {
  const table = document.getElementById("jobs-table");
  const tbody = document.getElementById("jobs-tbody");
  const loading = document.getElementById("jobs-loading");
  const empty = document.getElementById("jobs-empty");
  const btnRefresh = document.getElementById("btn-manual-refresh");
  const refreshLabel = document.getElementById("refresh-indicator");
  const healthDot = document.getElementById("health-dot");
  const healthText = document.getElementById("health-text");

  const modal = document.getElementById("diagnostic-modal");
  const modalError = document.getElementById("modal-error-summary");
  const modalLog = document.getElementById("modal-diagnostic-log");
  const btnClose = document.getElementById("btn-close-modal");
  const btnDone = document.getElementById("btn-modal-done");

  let timer = null;

  function fmtBytes(b) {
    if (!b) return "—";
    const u = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(b) / Math.log(1024));
    return (b / Math.pow(1024, i)).toFixed(i > 0 ? 1 : 0) + " " + u[i];
  }

  function fmtTime(iso) {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    } catch (_) { return iso; }
  }

  async function checkHealth() {
    try {
      const res = await fetch("/api/health");
      const d = await res.json();
      if (d.status === "healthy") {
        healthDot.className = "health-dot healthy";
        healthText.textContent = "FFmpeg OK · DB OK";
      } else {
        healthDot.className = "health-dot degraded";
        healthText.textContent = d.status + " (FFmpeg: " + d.ffmpeg + ")";
      }
    } catch (_) {
      healthDot.className = "health-dot degraded";
      healthText.textContent = "Unreachable";
    }
  }

  async function fetchJobs() {
    try {
      const res = await fetch("/api/jobs");
      if (!res.ok) throw new Error("HTTP " + res.status);
      const jobs = await res.json();

      loading.classList.add("hidden");

      if (!jobs.length) {
        empty.classList.remove("hidden");
        table.classList.add("hidden");
        return;
      }

      empty.classList.add("hidden");
      table.classList.remove("hidden");
      tbody.innerHTML = "";

      jobs.forEach((j) => {
        const tr = document.createElement("tr");
        const dur = j.encoding_duration_seconds != null ? j.encoding_duration_seconds + "s" : "—";
        const size = fmtBytes(j.total_output_size);

        let actionHTML;
        if (j.status === "READY") {
          actionHTML = '<a href="/watch/' + j.video_id + '" class="btn btn-primary btn-sm">Watch</a>';
        } else if (j.status === "FAILED") {
          actionHTML = '<button class="btn btn-ghost btn-sm btn-diag">Logs</button>';
        } else {
          actionHTML = '<span class="badge badge-' + j.status + '">' + (j.progress || 0) + '%</span>';
        }

        tr.innerHTML =
          '<td>' +
            '<span class="cell-id">' + j.id.substring(0, 10) + '</span>' +
            '<div class="cell-secondary">' + j.video_id.substring(0, 10) + '</div>' +
          '</td>' +
          '<td><span class="badge badge-' + j.status + '">' + j.status + '</span></td>' +
          '<td><span class="code-tag">' + (j.stage || "—") + '</span></td>' +
          '<td>' + dur + '</td>' +
          '<td>' + size + '</td>' +
          '<td>' + fmtTime(j.created_at) + '</td>' +
          '<td>' + actionHTML + '</td>';

        const diagBtn = tr.querySelector(".btn-diag");
        if (diagBtn) {
          diagBtn.addEventListener("click", () => {
            openModal(j.error_summary, j.diagnostic_log);
          });
        }

        tbody.appendChild(tr);
      });
    } catch (_) {}
  }

  function openModal(error, log) {
    modalError.textContent = error || "No summary available.";
    modalLog.textContent = log || "No diagnostic trace.";
    modal.classList.remove("hidden");
  }

  function closeModal() { modal.classList.add("hidden"); }
  btnClose.addEventListener("click", closeModal);
  btnDone.addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

  function startPolling() {
    if (timer) clearInterval(timer);
    timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchJobs();
        checkHealth();
      }
    }, 4000);
  }

  document.addEventListener("visibilitychange", () => {
    refreshLabel.textContent = document.visibilityState === "visible" ? "auto" : "paused";
    if (document.visibilityState === "visible") {
      fetchJobs();
      checkHealth();
    }
  });

  btnRefresh.addEventListener("click", () => { fetchJobs(); checkHealth(); });

  checkHealth();
  fetchJobs();
  startPolling();
});
