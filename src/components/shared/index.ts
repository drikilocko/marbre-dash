/** Composants partagés — à utiliser par toutes les features. */
export { PageHeader, type PrimaryAction } from './PageHeader';
export { EmptyState, ErrorState, LoadingState, QueryState } from './States';
export { StatCard } from './StatCard';
export { Sparkline } from './Sparkline';
export { DataTable, type DataTableProps } from './DataTable';
export { FormWizard, type WizardStep } from './FormWizard';
export { ConfirmDialog, ConfirmProvider, useConfirm, type ConfirmOptions } from './ConfirmDialog';
export { Toaster, toast, notify } from './Toaster';
