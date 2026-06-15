<template>
  <q-card flat class="form-section">
    <q-card-section>
      <div class="section-header">
        <q-icon v-if="icon" :name="icon" class="section-header__icon" />
        <div class="col">
          <div class="section-title">{{ title }}</div>
          <div v-if="subtitle" class="section-subtitle">{{ subtitle }}</div>
        </div>
        <div class="section-header__actions">
          <slot name="actions" />
        </div>
      </div>
      <div class="section-body">
        <slot />
      </div>
    </q-card-section>
  </q-card>
</template>

<script setup>
defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  icon: { type: String, default: '' },
});
</script>
