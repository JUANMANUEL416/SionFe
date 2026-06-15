<template>
  <div class="dialog-section" :class="{ 'dialog-section--inline': inline }">
    <div v-if="title" class="dialog-section__title">{{ title }}</div>
    <slot />
  </div>
</template>

<script setup>
defineProps({
  title: { type: String, default: '' },
  inline: { type: Boolean, default: false },
});
</script>
