import { DEFAULT_ROLES } from '@/auth/rbac';
import { RepositoryError } from '../repository';
import { generateSeed } from '../seed';
import { ensureLocalSeed, resetLocalDatabase } from '../seed';
import { ArtechDexie } from './db';
import { LocalDataSource } from './localRepository';

let db: ArtechDexie;
let ds: LocalDataSource;
let n = 0;

beforeEach(async () => {
  db = new ArtechDexie(`artech-test-${n++}`);
  ds = new LocalDataSource(db);
});
afterEach(async () => {
  await db.delete();
});

const newClient = (code: string, name = 'M. Kossi Amegah') => ({
  code,
  type: 'particulier' as const,
  name,
  phone: '+228 90 11 22 33',
});

describe('LocalRepository', () => {
  it('crée avec défauts, champs techniques et lit la ligne', async () => {
    const c = await ds.repo('clients').create(newClient('CLI-T1'));
    expect(c.id).toMatch(/[0-9a-f-]{36}/);
    expect(c.city).toBe('Lomé');
    expect(c.credit_limit).toBe(0);
    expect(c.email).toBeNull();
    expect(c.deleted_at).toBeNull();
    expect(await ds.repo('clients').get(c.id)).toEqual(c);
  });

  it('valide avec Zod et refuse les doublons de code', async () => {
    await expect(
      ds.repo('clients').create({ ...newClient('CLI-T2'), name: 'X' }),
    ).rejects.toMatchObject({ code: 'validation' });
    await ds.repo('clients').create(newClient('CLI-T3'));
    await expect(ds.repo('clients').create(newClient('CLI-T3'))).rejects.toMatchObject({
      code: 'conflict',
    });
  });

  it('filtre, recherche sans accents, trie et pagine', async () => {
    await ds
      .repo('clients')
      .createMany([
        newClient('A1', 'Mme Akossiwa Lawson'),
        newClient('A2', 'M. Edem Kpodar'),
        newClient('A3', 'M. Élom Kpodar'),
      ]);
    const found = await ds.repo('clients').list({ search: 'elom' });
    expect(found.map((c) => c.code)).toEqual(['A3']);
    const page = await ds
      .repo('clients')
      .page({ orderBy: { field: 'code', direction: 'desc' }, limit: 2 });
    expect(page.total).toBe(3);
    expect(page.rows.map((r) => r.code)).toEqual(['A3', 'A2']);
    expect(await ds.repo('clients').count({ where: { code: ['A1', 'A2'] } })).toBe(2);
  });

  it('met à jour, supprime logiquement, restaure et trace dans l’audit', async () => {
    const repo = ds.repo('clients');
    const c = await repo.create(newClient('CLI-T4'));
    const u = await repo.update(c.id, { score: 90 });
    expect(u.score).toBe(90);
    await repo.remove(c.id);
    expect(await repo.get(c.id)).toBeNull();
    expect(await repo.count()).toBe(0);
    expect(await repo.count({ includeDeleted: true })).toBe(1);
    await repo.restore(c.id);
    expect((await repo.get(c.id))?.score).toBe(90);
    const audit = await ds
      .repo('audit_logs')
      .list({ where: { entity_id: c.id }, orderBy: { field: 'created_at' } });
    expect(audit.map((a) => a.action)).toEqual(['create', 'update', 'delete', 'restore']);
  });

  it('applique les permissions du rôle connecté (miroir de la RLS)', async () => {
    const secretary = DEFAULT_ROLES.find((r) => r.code === 'secretaire')!;
    ds.setActor({ userId: null, permissions: secretary.permissions });
    await expect(ds.repo('payroll_runs').list()).rejects.toBeInstanceOf(RepositoryError);
    await expect(ds.repo('contracts').list()).rejects.toMatchObject({ code: 'forbidden' });
    await expect(ds.repo('clients').list()).resolves.toEqual([]);
    await expect(ds.repo('slabs').create({} as never)).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('une tranche réservée disparaît des disponibles', async () => {
    await resetLocalDatabase(db, { ref: new Date('2026-12-29T09:00:00Z') });
    const repo = ds.repo('slabs');
    const before = await repo.count({ where: { status: 'disponible' } });
    const [slab] = await repo.list({ where: { status: 'disponible' }, limit: 1 });
    await repo.update(slab!.id, { status: 'reservee' });
    expect(await repo.count({ where: { status: 'disponible' } })).toBe(before - 1);
  });
});

describe('seed', () => {
  const data = generateSeed({ ref: new Date('2026-12-29T09:00:00Z') });

  it('respecte les volumes demandés', () => {
    expect(data.employees).toHaveLength(25);
    expect(data.clients).toHaveLength(80);
    expect(data.materials).toHaveLength(40);
    expect(data.slabs).toHaveLength(300);
    expect(data.projects).toHaveLength(120);
    expect(data.users.map((u) => u.email).sort()).toEqual([
      'admin@artech.tg',
      'comptable@artech.tg',
      'secretaire@artech.tg',
    ]);
    expect(data.quotes.length).toBeGreaterThan(120);
    expect(data.invoices.length).toBeGreaterThan(100);
    expect(data.payments.length).toBeGreaterThan(100);
  });

  it('est déterministe et cohérent (clés étrangères, montants entiers)', () => {
    const again = generateSeed({ ref: new Date('2026-12-29T09:00:00Z') });
    expect(again.clients[0]).toEqual(data.clients[0]);
    const clientIds = new Set(data.clients.map((c) => c.id));
    expect(data.projects.every((p) => clientIds.has(p.client_id))).toBe(true);
    expect(
      data.invoices.every(
        (i) => Number.isInteger(i.total) && i.total === i.subtotal + i.tax_amount,
      ),
    ).toBe(true);
    expect(data.clients.every((c) => c.phone.startsWith('+228 '))).toBe(true);
    const numbers = data.invoices.map((i) => i.number);
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it('ne réensemence pas une base déjà remplie', async () => {
    const d = new ArtechDexie('artech-seed-once');
    expect(await ensureLocalSeed(d, { ref: new Date('2026-12-29T09:00:00Z') })).toBe(true);
    expect(await ensureLocalSeed(d)).toBe(false);
    expect(await d.store('slabs').count()).toBe(300);
    await d.delete();
  });
});
