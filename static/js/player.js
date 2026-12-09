document.addEventListener("DOMContentLoaded", () => {
  const video = document.getElementById("video-player");
  const qualitySelect = document.getElementById("quality-select");
  const metricRes = document.getElementById("metric-resolution");
  const metricBr = document.getElementById("metric-bitrate");
  const metricEng = document.getElementById("metric-engine");
  const errorOverlay = document.getElementById("player-error");
  const errorMsg = document.getElementById("player-error-message");
  const btnRetry = document.getElementById("btn-player-retry");
  const renditionsList = document.getElementById("renditions-list");

  if (!video) return;

  const videoId = video.dataset.videoId;
  const hlsUrl = "/stream/" + videoId + "/master.m3u8";
  let hls = null;

  function showError(msg) {
    errorMsg.textContent = msg;
    errorOverlay.classList.remove("hidden");
  }
  function hideError() { errorOverlay.classList.add("hidden"); }

  function fmtBitrate(bps) {
    if (!bps) return "—";
    return bps >= 1e6 ? (bps / 1e6).toFixed(1) + " Mbps" : Math.round(bps / 1e3) + " kbps";
  }

  function initPlayer() {
    hideError();

    // HLS.js path (Chrome, Firefox, Edge, Android)
    if (window.Hls && Hls.isSupported()) {
      metricEng.textContent = "HLS.js";

      if (hls) hls.destroy();
      hls = new Hls({ debug: false, enableWorker: true, lowLatencyMode: false });
      hls.loadSource(hlsUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        qualitySelect.innerHTML = '<option value="-1">Auto</option>';
        data.levels.forEach((lvl, i) => {
          const opt = document.createElement("option");
          opt.value = i;
          opt.textContent = lvl.height
            ? lvl.height + "p (" + fmtBitrate(lvl.bitrate) + ")"
            : "Level " + i;
          qualitySelect.appendChild(opt);
        });
        qualitySelect.disabled = false;
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_, data) => {
        const lvl = hls.levels[data.level];
        if (lvl) {
          metricRes.textContent = lvl.width + "×" + lvl.height;
          metricBr.textContent = fmtBitrate(lvl.bitrate);
        }
      });

      hls.on(Hls.Events.ERROR, (_, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
        } else {
          showError(
            data.type === Hls.ErrorTypes.NETWORK_ERROR
              ? "Network error loading stream segments."
              : "Playback error occurred."
          );
        }
      });

      qualitySelect.addEventListener("change", () => {
        const v = parseInt(qualitySelect.value, 10);
        hls.currentLevel = v;
      });
    }
    // Native HLS (Safari / iOS)
    else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      metricEng.textContent = "Native";
      video.src = hlsUrl;
      qualitySelect.innerHTML = '<option value="-1">Auto</option>';
      qualitySelect.disabled = true;

      video.addEventListener("loadedmetadata", () => {
        if (video.videoWidth) metricRes.textContent = video.videoWidth + "×" + video.videoHeight;
      });
      video.addEventListener("error", () => showError("Native HLS playback failed."));
    } else {
      metricEng.textContent = "—";
      showError("Your browser does not support HLS playback.");
    }
  }

  async function loadRenditions() {
    try {
      const res = await fetch("/api/videos/" + videoId);
      if (!res.ok) return;
      const data = await res.json();
      if (data.renditions && data.renditions.length) {
        renditionsList.innerHTML = "";
        data.renditions.forEach((r) => {
          const chip = document.createElement("div");
          chip.className = "rendition-chip";
          chip.innerHTML =
            "<strong>" + r.name + "</strong> &middot; " + r.width + "×" + r.height +
            " &middot; " + fmtBitrate(r.bitrate) +
            '<div class="chip-meta">' + r.segment_count + " segments &middot; " +
            (r.size_bytes / 1048576).toFixed(2) + " MB</div>";
          renditionsList.appendChild(chip);
        });
      } else {
        renditionsList.innerHTML = '<span style="color:var(--text-4);font-size:13px">No renditions available.</span>';
      }
    } catch (_) {
      renditionsList.innerHTML = '<span style="color:var(--text-4);font-size:13px">Could not load renditions.</span>';
    }
  }

  btnRetry.addEventListener("click", initPlayer);
  initPlayer();
  loadRenditions();
});
