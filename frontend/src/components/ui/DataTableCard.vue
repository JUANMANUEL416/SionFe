<template>
  <q-card flat class="data-card">
    <q-table
      v-bind="$attrs"
      flat
      dense
    >
      <template v-for="(_, slot) in $slots" v-slot:[slot]="scope">
        <slot :name="slot" v-bind="scope || {}" />
      </template>
    </q-table>
  </q-card>
</template>

<script setup>
defineOptions({ inheritAttrs: false });
</script>
