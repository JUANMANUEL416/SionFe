import { boot } from 'quasar/wrappers';
import AppDialog from 'src/components/ui/AppDialog.vue';
import DataTableCard from 'src/components/ui/DataTableCard.vue';
import DialogFormActions from 'src/components/ui/DialogFormActions.vue';
import DialogSection from 'src/components/ui/DialogSection.vue';
import FilterBar from 'src/components/ui/FilterBar.vue';
import FormActionsBar from 'src/components/ui/FormActionsBar.vue';
import FormSection from 'src/components/ui/FormSection.vue';
import PageHeader from 'src/components/ui/PageHeader.vue';
import ReadOnlyGrid from 'src/components/ui/ReadOnlyGrid.vue';

export default boot(({ app }) => {
  app.component('AppDialog', AppDialog);
  app.component('DataTableCard', DataTableCard);
  app.component('DialogFormActions', DialogFormActions);
  app.component('DialogSection', DialogSection);
  app.component('FilterBar', FilterBar);
  app.component('FormActionsBar', FormActionsBar);
  app.component('FormSection', FormSection);
  app.component('PageHeader', PageHeader);
  app.component('ReadOnlyGrid', ReadOnlyGrid);
});
