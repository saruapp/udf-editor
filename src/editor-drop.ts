/**
 * Editöre sürükle-bırak (SPEC §9.85).
 *
 * Editör yalnız UDF içe aktarabilir; bırakılan ilk dosya `.udf` değilse
 * içe aktarma yapılmaz, kullanıcıya mesaj gösterilir.
 */
export const UDF_DROP_ERROR = 'Editöre yalnız UDF (.udf) dosyası bırakılabilir.';

export function udfDropDecision(
  files: ArrayLike<File> | null | undefined,
): File | string | null {
  const file = files && files.length > 0 ? files[0] : null;
  if (!file) return null;
  return /\.udf$/i.test(file.name) ? file : UDF_DROP_ERROR;
}
