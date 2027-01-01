<script setup>
import { onMounted } from 'vue';
import { router } from '@inertiajs/vue3';
import Loader from '../Components/Loader.vue';

onMounted(() => {
    router.get('/game', {}, {
        replace: true,
    });
});
</script>

<template>
    <Loader />
</template>
