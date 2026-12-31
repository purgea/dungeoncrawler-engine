<script setup>
import { onMounted } from 'vue';
import { router } from '@inertiajs/vue3';
import Loader from '../Components/Loader.vue';

onMounted(() => {
    router.get('/game?new=1', {}, {
        replace: true,
    });
});
</script>

<template>
    <Loader />
</template>
