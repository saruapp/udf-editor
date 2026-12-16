import { afterEach, describe, expect, it, vi } from 'vitest';
import { pagesToExportHtml } from './editor-pages';
import { buildPrintDocument, printDocument } from './print-pdf';

const MARGINS = { top: 2.5, bottom: 2.5, left: 1.5, right: 1.5 };

interface FakeFrame {
  style: Record<string, string>;
  srcdoc: string;
  setAttribute: ReturnType<typeof vi.fn>;
  addEventListener: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
  contentWindow?: unknown;
  contentDocument?: unknown;
}

function fakeFrame(overrides: Partial<FakeFrame> = {}) {
  const listeners: Record<string, () => void> = {};
  const fake: FakeFrame = {
    style: {},
    srcdoc: '',
    setAttribute: vi.fn(),
    addEventListener: vi.fn((type: string, cb: () => void) => {
      listeners[type] = cb;
    }),
    remove: vi.fn(),
    ...overrides,
  };
  return { fake, listeners };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('buildPrintDocument', () => {
  it('A4 + @page marjları + sayfa kırma + tab-stop betiği içerir', () => {
    const exportHtml = pagesToExportHtml(
      '<section data-page="true"><p class="title">Başlık</p></section>' +
        '<section data-page="true"><p>İkinci sayfa</p></section>',
      'pdf',
    );
    const doc = buildPrintDocument(exportHtml, MARGINS);
    expect(doc).toContain('@page { size: A4; margin: 2.5cm 1.5cm 2.5cm 1.5cm; }');
    expect(doc).toContain('p { margin: 0 0 6pt; line-height: 1; }');
    expect(doc).toContain('page-break-after: always');
    expect(doc).toContain('data-udf-tab-stop-script');
    expect(doc).toContain('Başlık');
  });

  it('betik, olay işleyici ve uzak kaynağı temizler', () => {
    const doc = buildPrintDocument(
      '<p onclick="alert(1)">Metin</p><script>alert(2)</script>' +
        '<img src="http://evil/x.png">',
      MARGINS,
    );
    expect(doc).toContain('Metin');
    expect(doc).not.toContain('alert(');
    expect(doc).not.toContain('evil');
  });
});

describe('printDocument', () => {
  it('gizli iframe kurar, tab ölçer, yazdırır ve afterprint’te kaldırır', async () => {
    const winListeners: Record<string, () => void> = {};
    const win = {
      expandUdfTabStops: vi.fn(),
      focus: vi.fn(),
      print: vi.fn(),
      addEventListener: vi.fn((type: string, cb: () => void) => {
        winListeners[type] = cb;
      }),
    };
    const doc = { fonts: { ready: Promise.resolve() } };
    const { fake, listeners } = fakeFrame({
      contentWindow: win,
      contentDocument: doc,
    });
    vi.spyOn(document, 'createElement').mockReturnValue(
      fake as unknown as HTMLElement,
    );
    const appendSpy = vi
      .spyOn(document.body, 'appendChild')
      .mockImplementation((node) => node);

    const promise = printDocument('<p>Merhaba</p>', MARGINS);
    expect(appendSpy).toHaveBeenCalledWith(fake);
    expect(fake.srcdoc).toContain('@page');
    expect(fake.srcdoc).toContain('Merhaba');
    expect(fake.style.width).toBe('0');

    listeners.load();
    await promise;

    expect(win.expandUdfTabStops).toHaveBeenCalledWith(doc);
    expect(win.focus).toHaveBeenCalled();
    expect(win.print).toHaveBeenCalledTimes(1);
    expect(winListeners.afterprint).toBeDefined();
    winListeners.afterprint();
    expect(fake.remove).toHaveBeenCalledTimes(1);
  });

  it('contentWindow yoksa reddeder ve iframe’i kaldırır', async () => {
    const { fake, listeners } = fakeFrame();
    vi.spyOn(document, 'createElement').mockReturnValue(
      fake as unknown as HTMLElement,
    );
    vi.spyOn(document.body, 'appendChild').mockImplementation((node) => node);

    const promise = printDocument('<p>x</p>', MARGINS);
    listeners.load();
    await expect(promise).rejects.toThrow('Yazdırma çerçevesi yüklenemedi.');
    expect(fake.remove).toHaveBeenCalledTimes(1);
  });

  it('print hata fırlatırsa reddeder ve iframe’i kaldırır', async () => {
    const win = {
      expandUdfTabStops: vi.fn(),
      focus: vi.fn(),
      print: vi.fn(() => {
        throw new Error('print başarısız');
      }),
      addEventListener: vi.fn(),
    };
    const { fake, listeners } = fakeFrame({
      contentWindow: win,
      contentDocument: {},
    });
    vi.spyOn(document, 'createElement').mockReturnValue(
      fake as unknown as HTMLElement,
    );
    vi.spyOn(document.body, 'appendChild').mockImplementation((node) => node);

    const promise = printDocument('<p>x</p>', MARGINS);
    listeners.load();
    await expect(promise).rejects.toThrow('print başarısız');
    expect(fake.remove).toHaveBeenCalledTimes(1);
  });
});
