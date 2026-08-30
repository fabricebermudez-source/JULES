/**
 * LocalServerClient handles communication with the local Python REST server.
 */
class LocalServerClient {
    constructor(baseUrl = "http://127.0.0.1:5000") {
        this.baseUrl = baseUrl;
    }

    async checkHealth() {
        try {
            const response = await fetch(`${this.baseUrl}/health`);
            if (!response.ok) return false;
            const data = await response.json();
            return data.status === "ok";
        } catch (err) {
            return false;
        }
    }

    async analyzeSequenceFrames(framesData) {
        const response = await fetch(`${this.baseUrl}/analyze`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ frames: framesData })
        });
        if (!response.ok) {
            throw new Error(`Erreur lors de l'analyse : ${response.statusText}`);
        }
        return await response.json();
    }

    async generateSFXVariations(eventType, duration) {
        const response = await fetch(`${this.baseUrl}/generate-sfx`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                event_type: eventType,
                duration: duration
            })
        });
        if (!response.ok) {
            throw new Error(`Erreur de génération SFX : ${response.statusText}`);
        }
        return await response.json();
    }

    getAudioUrl(filename) {
        return `${this.baseUrl}/audio/${encodeURIComponent(filename)}`;
    }
}

if (typeof module !== "undefined") {
    module.exports = LocalServerClient;
}
