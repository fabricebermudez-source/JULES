/**
 * Main panel logic for Auto SFX Generator UXP Plugin
 */

document.addEventListener("DOMContentLoaded", () => {
    const serverClient = new LocalServerClient("http://127.0.0.1:5000");
    const pproApi = new PremiereProAPI();

    const statusBadge = document.getElementById("status-indicator");
    const statusText = document.getElementById("status-text");
    const btnReconnect = document.getElementById("btn-reconnect");
    const btnAnalyze = document.getElementById("btn-analyze");
    const btnImportAll = document.getElementById("btn-import-all");
    const eventsList = document.getElementById("events-list");
    const progressBar = document.getElementById("analysis-progress");
    const progressFill = document.getElementById("progress-fill");
    const progressLabel = document.getElementById("progress-label");

    let detectedEvents = [];
    let selectedVariations = {}; // eventId -> variationIndex (0, 1, 2)

    // Check backend server status
    async function checkServer() {
        statusText.innerText = "Vérification...";
        const isOnline = await serverClient.checkHealth();
        if (isOnline) {
            statusBadge.className = "status-badge online";
            statusText.innerText = "Serveur local connecté";
        } else {
            statusBadge.className = "status-badge offline";
            statusText.innerText = "Serveur local déconnecté";
        }
    }

    btnReconnect.addEventListener("click", checkServer);

    // Analyze sequence
    btnAnalyze.addEventListener("click", async () => {
        try {
            btnAnalyze.disabled = true;
            progressBar.classList.remove("hidden");
            progressFill.style.width = "10%";
            progressLabel.innerText = "Initialisation...";

            const seqInfo = await pproApi.getActiveSequenceInfo();
            progressFill.style.width = "30%";
            progressLabel.innerText = "Analyse des images de la séquence...";

            // Send simulated sequence framing data to server
            const frameSampleRate = parseInt(document.getElementById("sample-rate").value) || 2;
            const mockFrames = [];
            const duration = seqInfo.duration || 30.0;

            for (let t = 0; t < duration; t += frameSampleRate) {
                mockFrames.push({ timestamp: t, frame_id: `frame_${t}` });
            }

            progressFill.style.width = "60%";
            progressLabel.innerText = "Détection des événements visuels...";

            const response = await serverClient.analyzeSequenceFrames(mockFrames);
            detectedEvents = response.events || [];

            progressFill.style.width = "90%";
            progressLabel.innerText = "Génération des 3 variations de SFX en local...";

            // For each detected event, ensure SFX variations are generated
            for (let evt of detectedEvents) {
                const sfxRes = await serverClient.generateSFXVariations(evt.event_type, evt.duration || 3.0);
                evt.variations = sfxRes.variations;
                selectedVariations[evt.id] = 0; // Select variation 1 by default
            }

            progressFill.style.width = "100%";
            progressLabel.innerText = "Terminé !";

            renderEvents();
            btnImportAll.disabled = detectedEvents.length === 0;

            setTimeout(() => {
                progressBar.classList.add("hidden");
            }, 1000);

        } catch (err) {
            alert(`Erreur pendant l'analyse : ${err.message}`);
            progressBar.classList.add("hidden");
        } finally {
            btnAnalyze.disabled = false;
        }
    });

    // Render list of detected events with 3 SFX variations each
    function renderEvents() {
        if (!detectedEvents || detectedEvents.length === 0) {
            eventsList.innerHTML = `<div class="empty-state">Aucun événement sonore détecté dans cette séquence.</div>`;
            return;
        }

        eventsList.innerHTML = "";

        detectedEvents.forEach((evt) => {
            const card = document.createElement("div");
            card.className = "event-card";

            const formattedTime = `${evt.timestamp.toFixed(1)}s (durée: ${evt.duration}s)`;
            const selectedVarIdx = selectedVariations[evt.id] || 0;

            let variationsHtml = "";
            if (evt.variations && evt.variations.length > 0) {
                evt.variations.forEach((varObj, idx) => {
                    const isSelected = selectedVarIdx === idx;
                    variationsHtml += `
                        <div class="variation-item ${isSelected ? 'selected' : ''}" data-event-id="${evt.id}" data-var-idx="${idx}">
                            <div class="variation-controls">
                                <input type="radio" name="var_${evt.id}" ${isSelected ? 'checked' : ''} />
                                <span>${varObj.name} (${varObj.pitch_shift > 0 ? '+' : ''}${varObj.pitch_shift}st, filter:${varObj.filter_type})</span>
                            </div>
                            <button class="btn-play" data-audio-path="${varObj.filepath}">▶</button>
                        </div>
                    `;
                });
            }

            card.innerHTML = `
                <div class="event-header">
                    <span class="event-title">🔊 ${evt.label || evt.event_type}</span>
                    <span class="event-time">${formattedTime}</span>
                </div>
                <div class="variations-container">
                    <div style="font-size:10px; color:#aaa; margin-bottom:4px;">3 Variations disponibles :</div>
                    ${variationsHtml}
                </div>
            `;

            eventsList.appendChild(card);
        });

        // Event listeners for radio selection and audio preview
        eventsList.querySelectorAll(".variation-item").forEach(item => {
            item.addEventListener("click", (e) => {
                if (e.target.tagName === 'BUTTON' || e.target.classList.contains('btn-play')) return;
                const eventId = item.getAttribute("data-event-id");
                const varIdx = parseInt(item.getAttribute("data-var-idx"));
                selectedVariations[eventId] = varIdx;
                renderEvents();
            });
        });

        eventsList.querySelectorAll(".btn-play").forEach(btn => {
            btn.addEventListener("click", (e) => {
                e.stopPropagation();
                const audioPath = btn.getAttribute("data-audio-path");
                const audioUrl = serverClient.getAudioUrl(audioPath.split(/[/\\]/).pop());
                const audio = new Audio(audioUrl);
                audio.play();
            });
        });
    }

    // Insert selected SFX into Premiere Pro active timeline
    btnImportAll.addEventListener("click", async () => {
        btnImportAll.disabled = true;
        btnImportAll.innerText = "Insertion en cours...";

        try {
            let trackIndex = 0;
            for (let evt of detectedEvents) {
                const varIdx = selectedVariations[evt.id] || 0;
                const chosenVar = evt.variations[varIdx];

                if (chosenVar && chosenVar.filepath) {
                    await pproApi.insertAudioClip(chosenVar.filepath, evt.timestamp, trackIndex);
                    // Rotate or cycle free track logic
                    trackIndex = (trackIndex + 1) % 4;
                }
            }
            alert("Tous les bruitages ont été insérés avec succès sur vos pistes audio !");
        } catch (err) {
            alert(`Erreur lors de l'insertion : ${err.message}`);
        } finally {
            btnImportAll.disabled = false;
            btnImportAll.innerText = "🎵 Générer & Insérer tous les SFX dans Premiere Pro";
        }
    });

    // Check server on startup
    checkServer();
});
