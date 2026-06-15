<template>
  <div class="page-header">
    <div class="page-header__main">
      <div v-if="logoUrl" class="page-header__logo-wrap">
        <img :src="logoUrl" :alt="title" class="page-header__logo" />
      </div>
      <q-icon v-else-if="icon" :name="icon" class="page-header__icon" />
      <div>
        <h1 class="page-title">{{ title }}</h1>
        <p v-if="subtitle" class="page-subtitle">{{ subtitle }}</p>
        <div v-if="$slots.meta" class="page-header__meta">
          <slot name="meta" />
        </div>
      </div>
      <slot name="badge" />
      <HelpManualButton
        v-if="helpId"
        :manual-id="helpId"
        :section-id="helpSectionId"
        class="q-ml-xs"
      />
    </div>
    <q-space />
    <div v-if="$slots.actions" class="row q-gutter-sm">
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup>
import HelpManualButton from 'src/components/help/HelpManualButton.vue';

defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  icon: { type: String, default: '' },
  logoUrl: { type: String, default: '' },
  helpId: { type: String, default: '' },
  helpSectionId: { type: String, default: '' },
});
</script>
