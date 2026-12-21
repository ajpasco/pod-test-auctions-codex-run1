const lotId = /^[1-9][0-9]{0,18}$/;

export function isLotId(id: string): boolean {
  return lotId.test(id) && BigInt(id) <= 9_223_372_036_854_775_807n;
}
