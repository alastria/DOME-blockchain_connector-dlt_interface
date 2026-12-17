import { describe, expect, it } from "@jest/globals";
import { ethers } from "ethers";
import { mapEthersError } from "../../src/utils/ethersErrorMapper";

// Builds the errors exactly as ethers does, with its own Logger
const logger = new ethers.utils.Logger("test");
const createEthersError = (message: string, code: ethers.errors) => logger.makeError(message, code);

describe("mapEthersError", () => {
  it.each([
    [ethers.errors.NONCE_EXPIRED, "nonce has already been used", 409],
    [ethers.errors.REPLACEMENT_UNDERPRICED, "replacement fee too low", 409],
    [ethers.errors.TRANSACTION_REPLACED, "transaction was replaced", 409],
    [ethers.errors.NETWORK_ERROR, "could not detect network", 502],
    [ethers.errors.SERVER_ERROR, "bad response", 502],
    [ethers.errors.CALL_EXCEPTION, "call revert exception", 502],
    [ethers.errors.UNPREDICTABLE_GAS_LIMIT, "cannot estimate gas", 502],
    [ethers.errors.TIMEOUT, "timeout", 504],
    [ethers.errors.INVALID_ARGUMENT, "invalid arrayify value", 400],
    [ethers.errors.MISSING_ARGUMENT, "missing argument", 400],
    [ethers.errors.UNEXPECTED_ARGUMENT, "too many arguments", 400],
    [ethers.errors.INSUFFICIENT_FUNDS, "insufficient funds for intrinsic transaction cost", 500],
    [ethers.errors.UNKNOWN_ERROR, "unknown error", 500],
    [ethers.errors.NOT_IMPLEMENTED, "not implemented", 500],
    [ethers.errors.UNSUPPORTED_OPERATION, "unsupported operation", 500],
    [ethers.errors.BUFFER_OVERRUN, "buffer overrun", 500],
    [ethers.errors.NUMERIC_FAULT, "numeric fault", 500],
  ])("maps %s (%s) to HTTP %i", (code, reason, expectedStatus) => {
    const mapped = mapEthersError(createEthersError(reason, code));

    expect(mapped).toEqual({ status: expectedStatus, message: `${code}: ${reason}` });
  });

  it("uses the message when the error has no reason", () => {
    const error = Object.assign(new Error("connection refused"), { code: ethers.errors.NETWORK_ERROR });

    expect(mapEthersError(error)).toEqual({ status: 502, message: "NETWORK_ERROR: connection refused" });
  });

  it("prefers reason over message", () => {
    const error = Object.assign(new Error("original message"), {
      code: ethers.errors.NETWORK_ERROR,
      reason: "network unavailable",
    });

    expect(mapEthersError(error)).toEqual({
      status: 502,
      message: "NETWORK_ERROR: network unavailable",
    });
  });

  it.each([
    ["an error without code", new Error("boom")],
    ["an unknown error code", { code: "ECONNRESET" }],
    ["undefined", undefined],
    ["null", null],
    ["an empty object", {}],
    ["a string", "boom"],
    ["a number", 123],
    ["a boolean", false],
    ["an invalid code type", { code: 123 }],
    ["an inherited toString code", { code: "toString" }],
    ["an inherited constructor code", { code: "constructor" }],
    ["an inherited __proto__ code", { code: "__proto__" }],
  ])("returns undefined for %s", (_, error) => {
    expect(mapEthersError(error)).toBeUndefined();
  });
});
