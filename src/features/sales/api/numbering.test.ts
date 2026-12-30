import { formatDocNumber, nextDocNumber, numberingGaps } from './numbering';

describe('numérotation continue', () => {
  it('formate selon le modèle paramétré', () => {
    expect(formatDocNumber('FAC-{YYYY}-{####}', 2026, 7)).toBe('FAC-2026-0007');
    expect(formatDocNumber('AV{YY}/{###}', 2027, 12)).toBe('AV27/012');
    expect(formatDocNumber('DEV-{YYYY}-{####}', 2026, 12345)).toBe('DEV-2026-12345');
  });

  it("prend le compteur suivant de l'année, sans réutiliser un numéro", () => {
    const existing = ['FAC-2026-0001', 'FAC-2026-0002', 'FAC-2026-0009', 'FAC-2025-0150', 'X'];
    expect(nextDocNumber('FAC-{YYYY}-{####}', existing, '2026-12-29')).toEqual({
      number: 'FAC-2026-0010',
      seq: 10,
    });
  });

  it('repart à 1 au changement d’année', () => {
    expect(nextDocNumber('FAC-{YYYY}-{####}', ['FAC-2026-0210'], '2027-01-02').number).toBe(
      'FAC-2027-0001',
    );
  });

  it('gère un modèle avec caractères spéciaux', () => {
    expect(nextDocNumber('F.{YY}/{###}', ['F.26/004', 'F.26/001'], '2026-05-01').number).toBe(
      'F.26/005',
    );
  });

  it('détecte les trous de numérotation', () => {
    expect(
      numberingGaps('FAC-{YYYY}-{####}', ['FAC-2026-0001', 'FAC-2026-0003', 'FAC-2026-0004'], 2026),
    ).toEqual([2]);
    expect(numberingGaps('FAC-{YYYY}-{####}', [], 2026)).toEqual([]);
  });
});
