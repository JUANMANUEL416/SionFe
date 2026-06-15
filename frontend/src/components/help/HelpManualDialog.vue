<template>
  <AppDialog
    v-model="open"
    :title="manual?.title || 'Ayuda'"
    subtitle="Manual de uso"
    :icon="manual?.icon || 'help_outline'"
    min-width="560px"
    max-width="780px"
    scrollable
    max-body-height="72vh"
  >
    <div v-if="manual" class="help-manual">
      <q-list bordered separator class="rounded-borders q-mb-md">
        <q-item
          v-for="sec in manual.sections"
          :key="sec.id"
          clickable
          v-ripple
          :active="sec.id === activeSection"
          active-class="help-manual__nav-active"
          @click="scrollToSection(sec.id)"
        >
          <q-item-section avatar>
            <q-icon name="article" color="primary" />
          </q-item-section>
          <q-item-section>{{ sec.title }}</q-item-section>
        </q-item>
      </q-list>

      <div
        v-for="sec in manual.sections"
        :key="'body-' + sec.id"
        :id="sectionDomId(sec.id)"
        class="help-manual__section q-mb-lg"
      >
        <div class="help-manual__section-title">{{ sec.title }}</div>
        <div class="help-manual__body" v-html="sec.body" />
      </div>
    </div>

    <div v-else class="text-grey">Manual no disponible.</div>

    <template #actions>
      <q-btn flat label="Cerrar" v-close-popup color="primary" />
    </template>
  </AppDialog>
</template>

<script setup>
import { ref, watch, computed } from 'vue';
import { getManual } from 'src/content/manuales';

const open = defineModel({ type: Boolean, default: false });

const props = defineProps({
  manualId: { type: String, default: '' },
  sectionId: { type: String, default: '' },
});

const activeSection = ref('');
const manual = computed(() => (props.manualId ? getManual(props.manualId) : null));

function sectionDomId(id) {
  return `help-section-${props.manualId}-${id}`;
}

function scrollToSection(id) {
  activeSection.value = id;
  const el = document.getElementById(sectionDomId(id));
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

watch(open, (val) => {
  if (val && manual.value?.sections?.length) {
    const target = props.sectionId && manual.value.sections.some((s) => s.id === props.sectionId)
      ? props.sectionId
      : manual.value.sections[0].id;
    activeSection.value = target;
    setTimeout(() => scrollToSection(target), 200);
  }
});

watch(() => props.sectionId, (id) => {
  if (open.value && id) scrollToSection(id);
});
</script>

<style lang="scss">
.help-manual__nav-active {
  background: var(--sion-accent-soft, #e3f2fd);
}

.help-manual__section-title {
  font-size: 1rem;
  font-weight: 600;
  color: #334155;
  margin-bottom: 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--sion-border, #e2e8f0);
}

.help-manual__body {
  font-size: 0.9rem;
  line-height: 1.55;
  color: #475569;

  p { margin: 0 0 10px; }
  ul, ol { margin: 0 0 12px; padding-left: 1.25rem; }
  li { margin-bottom: 4px; }
  h4 { font-size: 0.85rem; font-weight: 600; margin: 14px 0 8px; color: #334155; }
  code {
    background: #f1f5f9;
    padding: 1px 5px;
    border-radius: 4px;
    font-size: 0.82rem;
  }
}

.help-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85rem;
  margin-bottom: 12px;

  th, td {
    border: 1px solid #e2e8f0;
    padding: 6px 10px;
    text-align: left;
  }
  th { background: #f8fafc; font-weight: 600; }
}

.help-pre {
  background: #1e293b;
  color: #e2e8f0;
  padding: 12px 14px;
  border-radius: 8px;
  font-size: 0.78rem;
  line-height: 1.45;
  overflow-x: auto;
  margin: 8px 0 12px;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
