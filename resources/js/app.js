import '../css/app.css';

import { createInertiaApp } from '@inertiajs/vue3';
import { createApp, h } from 'vue';

import cinzel from '../menu/Cinzel.ttf';
import '../menu/OFL.txt?url';

document.fonts.add(new FontFace('Cinzel', 'url(' + cinzel + ')', { weight: '400 900' }));

createInertiaApp({
    resolve: (name) => {
        const pages = import.meta.glob('./Pages/**/*.vue', { eager: true });

        return pages[`./Pages/${name}.vue`];
    },
    setup({ el, App, props, plugin }) {
        createApp({ render: () => h(App, props) })
            .use(plugin)
            .mount(el);
    },
});
