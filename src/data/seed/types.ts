import type { EntityName, EntityOf, Finish as DomainFinish, Material } from '@/domain';

export type Finish = DomainFinish;
export type MaterialFamily = Material['family'];

/** Résultat du générateur : des lignes complètes, validées, par table. */
export type SeedData = { [K in EntityName]: EntityOf<K>[] };
