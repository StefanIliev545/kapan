module.exports = {
  "packages/nextjs/**/*.{ts,tsx}": [
    "yarn workspace @se-2/nextjs lint-staged --fix --",
    () => "yarn next:check-types",
  ],
  "packages/hardhat/**/*.{ts,tsx}": "yarn hardhat:lint-staged --fix --",
};
