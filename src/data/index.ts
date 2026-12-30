/** Point d'entrée public de la couche de données. */
export * from './repository';
export * from './hooks';
export { DataProvider, useDataRuntime, useDataSource } from './DataContext';
export { getDataRuntime, type DataRuntime } from './datasource';
export { readConfig, type AppConfig, type DataMode } from './config';
