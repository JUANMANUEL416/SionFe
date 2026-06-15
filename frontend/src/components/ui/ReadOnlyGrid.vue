<template>
  <div class="row q-col-gutter-md">
    <div
      v-for="item in items"
      :key="item.label"
      :class="item.class || 'col-12 col-sm-6 col-md-4'"
    >
      <div class="text-caption text-grey-7">{{ item.label }}</div>
      <div class="text-body2">
        <slot :name="item.slot" :item="item">
          <q-badge v-if="item.badge" :color="item.badgeColor || 'grey'">{{ item.value }}</q-badge>
          <span v-else>{{ item.value ?? '—' }}</span>
        </slot>
      </div>
    </div>
  </div>
</template>

<script setup>
defineProps({
  items: { type: Array, default: () => [] },
});
</script>
