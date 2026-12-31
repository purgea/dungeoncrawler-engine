import { ref } from 'vue';
import { normalizeSettings, readSettings, saveSettings } from './RunState.js';

const meta = document.querySelector('meta[name="desktop-preferences"]');
export const desktop = Boolean(meta);
const stored = desktop && JSON.parse(meta.content);
export const settings = ref(stored ? normalizeSettings(stored) : readSettings());

export async function applyPreferences(draft) {
    const next = normalizeSettings(draft);
    if (desktop) {
        const response = await fetch('/preferences', {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]').content,
            },
            body: JSON.stringify({ preferences: JSON.stringify(next) }),
        });
        if (response.status !== 204) throw new Error('Could not save desktop preferences');
    } else {
        saveSettings(next);
    }
    settings.value = next;
}
