/** Small synthesized effects keep combat readable without extra asset downloads. */
export class GameAudio {
    constructor() { this.context = null; this.volume = 1; }
    static SFX_GAIN = 2;
    unlock() {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        this.context ??= new AudioContext();
        if (this.context.state === 'suspended') this.context.resume().catch(() => {});
    }
    play(kind) {
        const ctx = this.context;
        if (!ctx || !this.volume || ctx.state !== 'running') return;
        const notes = {
            wand: [640, 180, 0.12, 'triangle', 0.035], crossbow: [190, 45, 0.16, 'sawtooth', 0.025],
            emberstaff: [95, 35, 0.32, 'sawtooth', 0.035], hit: [130, 60, 0.07, 'square', 0.02],
            hurt: [80, 35, 0.22, 'sawtooth', 0.045], kill: [160, 30, 0.23, 'triangle', 0.06],
            pickup: [440, 880, 0.18, 'sine', 0.06], sigil: [330, 990, 0.65, 'sine', 0.07],
            empty: [70, 60, 0.05, 'square', 0.02], portal: [180, 720, 1.1, 'sine', 0.08],
            warning: [280, 220, 0.14, 'triangle', 0.025],
            'boss-warning': [165, 440, 0.55, 'triangle', 0.055],
            'boss-impact': [85, 28, 0.45, 'sawtooth', 0.04],
            'boss-awaken': [55, 110, 1.8, 'triangle', 0.065],
        };
        const [from, to, duration, type, volume] = notes[kind] || notes.pickup;
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(from, ctx.currentTime);
        oscillator.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + duration);
        gain.gain.setValueAtTime(volume * GameAudio.SFX_GAIN * this.volume, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001 * this.volume, ctx.currentTime + duration);
        oscillator.connect(gain).connect(ctx.destination);
        oscillator.start();
        oscillator.stop(ctx.currentTime + duration);
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    }
    dispose() { this.context?.close().catch(() => {}); this.context = null; }
}
