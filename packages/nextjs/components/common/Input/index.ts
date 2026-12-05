// Wallet dropdowns abbreviate addresses and preserve dot-separated names.
export const isENS = (address = "") => /.+\..+/.test(address);
