// Convivium Spoken Cadence / Audio Preview Service ("Ear Test")
// Uses the browser's Web Speech API to read passages aloud for comparing translator rhythm,
// plus curated links to notable commercial and LibriVox audiobooks.

const CURATED_AUDIOBOOKS = {
  "homer-odyssey:fagles": { narrator: "Sir Ian McKellen", platform: "Audible / Library", note: "Acclaimed dramatic unabridged recording" },
  "homer-odyssey:wilson": { narrator: "Claire Danes", platform: "Audible / Library", note: "Crisp, intimate iambic pentameter performance" },
  "homer-odyssey:lombardo": { narrator: "Stanley Lombardo", platform: "Parmigianino / Audible", note: "Read by the translator himself with percussive energy" },
  "homer-iliad:fagles": { narrator: "Derek Jacobi", platform: "Audible / Library", note: "Abridged & unabridged classical performance" },
  "homer-iliad:wilson": { narrator: "Audra McDonald", platform: "Audible / Library", note: "Expressive 2023 unabridged performance" },
  "virgil-aeneid:fagles": { narrator: "Simon Callow", platform: "Penguin Audio", note: "Theatrical, full-bodied epic narration" },
  "beowulf:heaney": { narrator: "Seamus Heaney", platform: "Faber / HighBridge", note: "Read by the Nobel laureate himself" },
  "dante-inferno:mandelbaum": { narrator: "Edoardo Ballerini", platform: "Audible / Library", note: "Lucid, resonant modern studio recording" }
};

export const AudioService = {
  activeKey: null,
  rate: 0.95,

  isSupported() {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  },

  isSpeaking(key = null) {
    if (!this.isSupported()) return false;
    if (key) return window.speechSynthesis.speaking && this.activeKey === key;
    return window.speechSynthesis.speaking;
  },

  stop() {
    if (this.isSupported()) {
      window.speechSynthesis.cancel();
    }
    this.activeKey = null;
  },

  /**
   * Speak a translation excerpt aloud using Web Speech API.
   * Calling again with the same key toggles playback off.
   */
  toggleSpeak(key, rawText, { onStart, onEnd } = {}) {
    if (!this.isSupported()) return false;

    if (this.isSpeaking(key)) {
      this.stop();
      if (typeof onEnd === "function") onEnd();
      return false;
    }

    this.stop();
    const cleanText = String(rawText || "")
      .replace(/\s*\/\s*/g, ", ")
      .replace(/\s+/g, " ")
      .trim();

    if (!cleanText) return false;

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = "en-US";
    utterance.rate = this.rate;

    // Prefer a natural English voice if available
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find(v => /en-(GB|US)/i.test(v.lang) && /natural|google|samantha|daniel|aria|libby/i.test(v.name))
      || voices.find(v => /en-(GB|US)/i.test(v.lang));
    if (preferred) utterance.voice = preferred;

    this.activeKey = key;
    utterance.onstart = () => {
      if (typeof onStart === "function") onStart();
    };
    utterance.onend = () => {
      if (this.activeKey === key) this.activeKey = null;
      if (typeof onEnd === "function") onEnd();
    };
    utterance.onerror = () => {
      if (this.activeKey === key) this.activeKey = null;
      if (typeof onEnd === "function") onEnd();
    };

    window.speechSynthesis.speak(utterance);
    return true;
  },

  getAudiobookInfo(textId, edition) {
    if (!edition) return null;
    const exact = CURATED_AUDIOBOOKS[`${textId}:${edition.id}`];
    if (exact) return exact;

    const yr = parseInt(String(edition.year || "").match(/\d{4}/)?.[0] || "2000", 10);
    if (yr < 1929) {
      return {
        narrator: "LibriVox Volunteers",
        platform: "LibriVox (Free Public Domain Audio)",
        url: `https://librivox.org/search?q=${encodeURIComponent(edition.name.replace(/\([^)]*\)/g, "").trim())}`
      };
    }
    return null;
  }
};
