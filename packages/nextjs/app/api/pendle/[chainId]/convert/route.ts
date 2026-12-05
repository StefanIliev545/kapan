import { addressPattern, pendleResponse, validChain } from "../../proxy.server";

// The same router accepted by the deployed Kapan Pendle gateways and wallet approval flow.
const PENDLE_ROUTER = "0x888888888889758f76e7103c6cbf23abbf58f946";
const positiveAmount = (value: unknown) => typeof value === "string" && /^[1-9]\d{0,77}$/.test(value);

export async function GET(request: Request, { params }: { params: Promise<{ chainId: string }> }) {
  const { chainId } = await params;
  const { searchParams } = new URL(request.url);
  const list = (name: string) => searchParams.getAll(name).flatMap(value => value.split(","));
  const inputs = list("tokensIn");
  const outputs = list("tokensOut");
  const amounts = list("amountsIn");
  if (
    !validChain(chainId) ||
    !addressPattern.test(searchParams.get("receiver") ?? "") ||
    !inputs.length ||
    !outputs.length ||
    inputs.length !== amounts.length ||
    ![...inputs, ...outputs].every(token => addressPattern.test(token)) ||
    !amounts.every(positiveAmount)
  ) {
    return Response.json({ error: "Invalid Pendle convert request" }, { status: 400 });
  }

  for (const name of ["tokensIn", "tokensOut", "amountsIn", "aggregators"]) {
    if (searchParams.has(name)) searchParams.set(name, list(name).join(","));
  }
  return pendleResponse(request, `/core/v2/sdk/${chainId}/convert?${searchParams}`, data => {
    const route = data.routes?.[0];
    const tx = route?.tx;
    return (
      Array.isArray(data.inputs) &&
      data.inputs.length === inputs.length &&
      inputs.every(
        (token, i) =>
          data.inputs[i]?.token?.toLowerCase() === token.toLowerCase() && data.inputs[i].amount === amounts[i],
      ) &&
      typeof tx?.to === "string" &&
      tx.to.toLowerCase() === PENDLE_ROUTER &&
      typeof tx.data === "string" &&
      /^0x(?:[\da-f]{2}){4,}$/i.test(tx.data) &&
      Array.isArray(route.outputs) &&
      route.outputs.length === outputs.length &&
      outputs.every(
        (token, i) =>
          route.outputs[i]?.token?.toLowerCase() === token.toLowerCase() && positiveAmount(route.outputs[i].amount),
      )
    );
  });
}
