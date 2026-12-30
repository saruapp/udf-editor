import { describe, expect, it } from 'vitest';
import { UDF_DROP_ERROR, udfDropDecision } from './editor-drop';

const file = (name: string) => new File(['x'], name, { type: 'application/udf' });

describe('editöre sürükle-bırak (SPEC §9.85)', () => {
  it('.udf dosyası kabul edilir (büyük/küçük harf)', () => {
    expect(udfDropDecision([file('belge.udf')])).toBeInstanceOf(File);
    expect(udfDropDecision([file('BELGE.UDF')])).toBeInstanceOf(File);
    expect((udfDropDecision([file('son-tutanak.udf')]) as File).name).toBe('son-tutanak.udf');
  });

  it('.udf dışındaki dosya uyarı mesajı döner', () => {
    expect(udfDropDecision([file('belge.pdf')])).toBe(UDF_DROP_ERROR);
    expect(udfDropDecision([file('belge.docx')])).toBe(UDF_DROP_ERROR);
  });

  it('dosya yoksa sessizce yok sayılır', () => {
    expect(udfDropDecision([])).toBeNull();
    expect(udfDropDecision(null)).toBeNull();
    expect(udfDropDecision(undefined)).toBeNull();
  });
});
