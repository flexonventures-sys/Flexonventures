/**
 * Production: a category with no entry limit is stored at the contract's ceiling (`NO_ENTRY_LIMIT`, 512 places):
 * its places read "no limit" instead of "of 512".
 */
export const NO_ENTRY_LIMIT = 512;
export const isUnlimited = (max: number) => max >= NO_ENTRY_LIMIT;
