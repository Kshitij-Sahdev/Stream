document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("upload-form");
  const fileInput = document.getElementById("file-input");
  const dropZone = document.getElementById("drop-zone");
  const selectedFileInfo = document.getElementById("selected-file-info");
  const selectedFileName = document.getElementById("selected-file-name");
  const selectedFileSize = document.getElementById("selected-file-size");
  const btnRemove = document.getElementById("btn-remove-file");
  const btnSubmit = document.getElementById("btn-submit-upload");
  const progressContainer = document.getElementById("upload-progress-container");
  const progressFill = document.getElementById("progress-bar-fill");
  const progressPct = document.getElementById("progress-percentage");
  const progressLabel = document.getElementById("progress-stage-label");
  const uploadError = document.getElementById("upload-error");

  const uploadCard = document.getElementById("upload-card");
  const postCard = document.getElementById("post-upload-card");
  const postBadge = document.getElementById("post-status-badge");
  const postTitle = document.getElementById("post-video-title");
  const postMessage = document.getElementById("post-status-message");
  const postJobId = document.getElementById("post-job-id");
  const postStage = document.getElementById("post-job-stage");
  const linkWatch = document.getElementById("link-to-watch");

  let selectedFile = null;
  let jobPoll = null;

  const MAX_SIZE = 500 * 1024 * 1024;

  function formatBytes(b) {
    if (!b) return "0 B";
    const u = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(b) / Math.log(1024));
    return (b / Math.pow(1024, i)).toFixed(1) + " " + u[i];
  }

  function showError(msg) { uploadError.textContent = msg; uploadError.classList.remove("hidden"); }
  function hideError() { uploadError.classList.add("hidden"); }

  function selectFile(file) {
    hideError();
    if (!file) return;
    if (file.size > MAX_SIZE) {
      showError("File exceeds the 500 MB limit (" + formatBytes(file.size) + ").");
      return;
    }
    selectedFile = file;
    selectedFileName.textContent = file.name;
    selectedFileSize.textContent = formatBytes(file.size);
    selectedFileInfo.classList.remove("hidden");
    dropZone.classList.add("hidden");
    btnSubmit.disabled = false;

    const titleInput = document.getElementById("video-title");
    if (!titleInput.value) titleInput.value = file.name.replace(/\.[^/.]+$/, "");
  }

  function resetFile() {
    selectedFile = null;
    fileInput.value = "";
    selectedFileInfo.classList.add("hidden");
    dropZone.classList.remove("hidden");
    btnSubmit.disabled = true;
  }

  fileInput.addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) selectFile(e.target.files[0]);
  });
  btnRemove.addEventListener("click", resetFile);

  ["dragenter", "dragover"].forEach((ev) =>
    dropZone.addEventListener(ev, (e) => { e.preventDefault(); dropZone.classList.add("dragover"); })
  );
  ["dragleave", "drop"].forEach((ev) =>
    dropZone.addEventListener(ev, (e) => { e.preventDefault(); dropZone.classList.remove("dragover"); })
  );
  dropZone.addEventListener("drop", (e) => {
    if (e.dataTransfer.files && e.dataTransfer.files[0]) selectFile(e.dataTransfer.files[0]);
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!selectedFile) return;

    hideError();
    btnSubmit.disabled = true;
    progressContainer.classList.remove("hidden");
    progressFill.style.width = "0%";
    progressPct.textContent = "0%";
    progressLabel.textContent = "Uploading…";

    const fd = new FormData();
    fd.append("file", selectedFile);
    const t = document.getElementById("video-title").value.trim();
    if (t) fd.append("title", t);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/videos", true);

    xhr.upload.onprogress = (ev) => {
      if (!ev.lengthComputable) return;
      const pct = Math.round((ev.loaded / ev.total) * 100);
      progressFill.style.width = pct + "%";
      progressPct.textContent = pct + "%";
      if (pct >= 100) {
        progressLabel.textContent = "Processing upload…";
        progressFill.classList.add("indeterminate");
      }
    };

    xhr.onload = () => {
      progressFill.classList.remove("indeterminate");
      if (xhr.status === 201) {
        try {
          const d = JSON.parse(xhr.responseText);
          showPostUpload(d);
        } catch (_) {
          showError("Unexpected server response.");
          btnSubmit.disabled = false;
        }
      } else {
        let msg = "Upload failed (HTTP " + xhr.status + ")";
        try { msg = JSON.parse(xhr.responseText).detail || msg; } catch (_) {}
        showError(msg);
        btnSubmit.disabled = false;
        progressContainer.classList.add("hidden");
      }
    };

    xhr.onerror = () => {
      progressFill.classList.remove("indeterminate");
      showError("Network error during upload.");
      btnSubmit.disabled = false;
      progressContainer.classList.add("hidden");
    };

    xhr.send(fd);
  });

  function showPostUpload(data) {
    uploadCard.classList.add("hidden");
    postCard.classList.remove("hidden");
    postTitle.textContent = data.title;
    postJobId.textContent = data.job_id.substring(0, 12) + "…";
    postStage.textContent = "queued";
    setBadge("QUEUED");
    pollJob(data.job_id, data.video_id);
  }

  function setBadge(status) {
    postBadge.textContent = status;
    postBadge.className = "badge badge-" + status;
  }

  function pollJob(jobId, videoId) {
    if (jobPoll) clearInterval(jobPoll);
    jobPoll = setInterval(async () => {
      try {
        const res = await fetch("/api/jobs/" + jobId);
        if (!res.ok) return;
        const j = await res.json();

        setBadge(j.status);
        postStage.textContent = j.stage || "—";

        if (j.status === "READY") {
          clearInterval(jobPoll);
          postMessage.textContent =
            "Transcoding complete (" + (j.encoding_duration_seconds || "?") + "s). Ready for HLS playback.";
          linkWatch.href = "/watch/" + videoId;
          linkWatch.classList.remove("hidden");
        } else if (j.status === "FAILED") {
          clearInterval(jobPoll);
          postMessage.textContent = "Failed: " + (j.error_summary || "Unknown error");
        } else if (j.status === "PROCESSING") {
          postMessage.textContent = "FFmpeg transcoding in progress (stage: " + (j.stage || "encoding") + ")…";
        }
      } catch (_) {}
    }, 2000);
  }
});
