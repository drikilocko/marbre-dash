import type { Lead } from '@/domain';
import {
  computeClientScore,
  groupByStage,
  nextClientCode,
  normalizeTag,
  pipelineValue,
  stageChangePatch,
  winRate,
} from './crmLogic';

const lead = (stage: Lead['stage'], amount = 1_000_000, probability = 50) =>
  ({ id: stage + amount, stage, estimated_amount: amount, probability }) as Lead;

describe('CRM', () => {
  it('génère le code client suivant sans réutiliser un numéro', () => {
    expect(nextClientCode(['CLI-0001', 'CLI-0080', 'X-9'])).toBe('CLI-0081');
    expect(nextClientCode([])).toBe('CLI-0001');
  });

  it('regroupe le pipeline par étape', () => {
    const g = groupByStage([lead('nouveau'), lead('perdu'), lead('nouveau', 2)]);
    expect(g.nouveau).toHaveLength(2);
    expect(g.perdu).toHaveLength(1);
    expect(g.gagne).toHaveLength(0);
  });

  it('calcule la valeur brute et pondérée du pipeline ouvert', () => {
    expect(
      pipelineValue([
        lead('nouveau', 1_000_000, 10),
        lead('negociation', 2_000_000, 65),
        lead('gagne', 9_000_000, 100),
      ]),
    ).toEqual({ gross: 3_000_000, weighted: 100_000 + 1_300_000 });
  });

  it('calcule le taux de transformation', () => {
    expect(winRate([lead('gagne'), lead('perdu'), lead('gagne'), lead('nouveau')])).toBeCloseTo(
      66.67,
      1,
    );
    expect(winRate([lead('nouveau')])).toBeNull();
  });

  it('exige un motif de perte et l’efface en sortant de « Perdu »', () => {
    expect(() => stageChangePatch(lead('negociation'), 'perdu')).toThrow('motif');
    expect(stageChangePatch(lead('negociation'), 'perdu', ' Prix ')).toEqual({
      stage: 'perdu',
      probability: 0,
      lost_reason: 'Prix',
    });
    expect(stageChangePatch(lead('perdu'), 'negociation')).toEqual({
      stage: 'negociation',
      probability: 65,
      lost_reason: null,
    });
  });

  it('calcule un score client borné entre 0 et 100', () => {
    expect(
      computeClientScore({
        paidRevenue: 25_000_000,
        lateInvoices: 0,
        totalInvoices: 6,
        quotes: 4,
        acceptedQuotes: 4,
        daysSinceLastContact: 3,
      }),
    ).toBe(100);
    expect(
      computeClientScore({
        paidRevenue: 0,
        lateInvoices: 0,
        totalInvoices: 0,
        quotes: 0,
        acceptedQuotes: 0,
        daysSinceLastContact: null,
      }),
    ).toBe(20);
    expect(
      computeClientScore({
        paidRevenue: 2_000_000,
        lateInvoices: 2,
        totalInvoices: 4,
        quotes: 4,
        acceptedQuotes: 1,
        daysSinceLastContact: 200,
      }),
    ).toBe(16 + 13 + 5 + 5);
  });

  it('normalise les étiquettes', () => {
    expect(normalizeTag('  Chantier   EN cours ')).toBe('chantier en cours');
    expect(normalizeTag('VIP')).toBe('VIP');
    expect(normalizeTag('   ')).toBe('');
  });
});
