import { alchemyProvider, avnuPaymasterProvider, publicProvider } from "@starknet-react/core";
import scaffoldConfig from "~~/scaffold.config";

const provider = scaffoldConfig.alchemyApiKey
  ? alchemyProvider({ apiKey: scaffoldConfig.alchemyApiKey })
  : publicProvider();
export const paymasterProvider = avnuPaymasterProvider({});
export default provider;
