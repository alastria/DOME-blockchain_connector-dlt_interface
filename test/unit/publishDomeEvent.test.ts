import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { ethers } from "ethers";

import { publishDOMEEvent } from "../../src/api/DLTInterface";
import { IllegalArgumentError } from "../../src/exceptions/IllegalArgumentError";

// Mock blockchain interactions
const mockGetNetwork = jest.fn<() => Promise<{ chainId: number | null | undefined }>>();
const mockGetTransaction = jest.fn<(hash: string) => Promise<{ blockNumber: number }>>();
const mockGetBlock = jest.fn<(blockNumber: number) => Promise<{ timestamp: number }>>();
const mockWait = jest.fn<() => Promise<void>>();

const mockEmitNewEvent = jest.fn<
  (...args: unknown[]) => Promise<{
    hash: string;
    wait: typeof mockWait;
  }>
>();

jest.mock("ethers", () => {
  const actual = jest.requireActual<typeof import("ethers")>("ethers");

  return {
    ...actual,
    ethers: {
      ...actual.ethers,
      providers: {
        ...actual.ethers.providers,
        JsonRpcProvider: jest.fn().mockImplementation(() => ({
          getNetwork: mockGetNetwork,
          getTransaction: mockGetTransaction,
          getBlock: mockGetBlock,
        })),
      },
      Wallet: jest.fn().mockImplementation(() => ({
        address: "0xWalletAddress",
        publicKey: "0xPublicKey",
      })),
      Contract: jest.fn().mockImplementation(() => ({
        address: "0xContractAddress",
        emitNewEvent: mockEmitNewEvent,
      })),
    },
  };
});

describe("publishDOMEEvent", () => {
  const validParams = {
    eventType: "CREATE",
    dataLocation: "https://example.com/data",
    relevantMetadata: ["metadata1", "metadata2"],
    iss: "0xIssuerHash",
    entityIDHash: "0xEntityHash",
    previousEntityHash: "0xPreviousHash",
    rpcAddress: "http://localhost:8545",
  };

  const transactionHash = "0xTransactionHash";
  const blockNumber = 123;
  const timestamp = 1700000000;
  const chainId = 31337;

  // Allows overriding individual parameters for each test
  const publish = (overrides: Partial<typeof validParams> = {}) => {
    const params = { ...validParams, ...overrides };

    return publishDOMEEvent(
      params.eventType,
      params.dataLocation,
      params.relevantMetadata,
      params.iss,
      params.entityIDHash,
      params.previousEntityHash,
      params.rpcAddress
    );
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockGetNetwork.mockReset().mockResolvedValue({ chainId });
    mockGetTransaction.mockReset().mockResolvedValue({ blockNumber });
    mockGetBlock.mockReset().mockResolvedValue({ timestamp });
    mockWait.mockReset().mockResolvedValue(undefined);

    mockEmitNewEvent.mockReset().mockResolvedValue({
      hash: transactionHash,
      wait: mockWait,
    });
  });

  describe("input validation", () => {
    it.each<[string, string | null | undefined, string]>([
      ["eventType", "", "The eventType is blank."],
      ["eventType", null, "The eventType is null."],
      ["eventType", undefined, "The eventType is null."],

      ["dataLocation", "", "The dataLocation is blank."],
      ["dataLocation", null, "The dataLocation is null."],
      ["dataLocation", undefined, "The dataLocation is null."],

      ["iss", "", "The iss identifier is blank."],
      ["iss", null, "The iss identifier is null."],
      ["iss", undefined, "The iss identifier is null."],

      ["entityIDHash", "", "The entity identifier hash is blank."],
      ["entityIDHash", null, "The entity identifier hash is null."],
      ["entityIDHash", undefined, "The entity identifier hash is null."],

      ["previousEntityHash", null, "The previousEntityHash is null."],
      ["previousEntityHash", undefined, "The previousEntityHash is null."],

      ["rpcAddress", "", "The rpc address is null."],
      ["rpcAddress", null, "The rpc address is null."],
      ["rpcAddress", undefined, "The rpc address is null."],
    ])(
      "throws IllegalArgumentError when %s is %p",
      async (field, value, expectedMessage) => {
        const result = publish({ [field]: value });

        await expect(result).rejects.toThrow(IllegalArgumentError);
        await expect(result).rejects.toThrow(expectedMessage);

        expect(ethers.providers.JsonRpcProvider).not.toHaveBeenCalled();
        expect(mockEmitNewEvent).not.toHaveBeenCalled();
      }
    );
  });

  describe("successful publication", () => {
    it("returns the timestamp of the block containing the transaction", async () => {
      const result = await publish();

      expect(result).toBe(timestamp);
    });

    it("creates the provider with the supplied RPC address", async () => {
      await publish();

      expect(ethers.providers.JsonRpcProvider).toHaveBeenCalledWith(
        validParams.rpcAddress
      );
    });

    it("retrieves the blockchain network", async () => {
      await publish();

      expect(mockGetNetwork).toHaveBeenCalledTimes(1);
    });

    it("calls emitNewEvent with the expected parameters", async () => {
      await publish();

      expect(mockEmitNewEvent).toHaveBeenCalledTimes(1);

      expect(mockEmitNewEvent).toHaveBeenCalledWith(
        validParams.iss,
        "0xWalletAddress",
        validParams.entityIDHash,
        validParams.previousEntityHash,
        validParams.eventType,
        validParams.dataLocation,
        [...validParams.relevantMetadata, String(chainId)]
      );
    });

    it("waits for the transaction to be mined", async () => {
      await publish();

      expect(mockWait).toHaveBeenCalledTimes(1);
    });

    it("retrieves the transaction using its hash", async () => {
      await publish();

      expect(mockGetTransaction).toHaveBeenCalledWith(transactionHash);
    });

    it("retrieves the block using the transaction block number", async () => {
      await publish();

      expect(mockGetBlock).toHaveBeenCalledWith(blockNumber);
    });

    it("allows an empty previousEntityHash", async () => {
      await expect(
        publish({ previousEntityHash: "" })
      ).resolves.toBe(timestamp);
    });
  });

  describe("metadata handling", () => {
    it("appends the chain ID as a string to the metadata", async () => {
      await publish();

      expect(mockEmitNewEvent.mock.calls[0][6]).toEqual([
        "metadata1",
        "metadata2",
        "31337",
      ]);
    });

    it.each([null, undefined])(
      "does not append the chain ID when it is %p",
      async (chainId) => {
        mockGetNetwork.mockResolvedValueOnce({ chainId });

        await publish();

        expect(mockEmitNewEvent.mock.calls[0][6]).toEqual(
          validParams.relevantMetadata
        );
      }
    );

    it("appends the chain ID when the metadata array is empty", async () => {
      await publish({ relevantMetadata: [] });

      expect(mockEmitNewEvent.mock.calls[0][6]).toEqual(["31337"]);
    });

    it("does not modify the original metadata array", async () => {
      const metadata = ["metadata1", "metadata2"];

      await publish({ relevantMetadata: metadata });

      expect(metadata).toEqual(["metadata1", "metadata2"]);
    });

    it("appends the chain ID when it is zero", async () => {
      mockGetNetwork.mockResolvedValueOnce({ chainId: 0 });

      await publish();

      expect(mockEmitNewEvent.mock.calls[0][6]).toEqual([
        "metadata1",
        "metadata2",
        "0",
      ]);
    });
  });

  describe("error handling", () => {
    const logger = new ethers.utils.Logger("test");

    it("propagates network errors", async () => {
      const error = logger.makeError(
        "could not detect network",
        ethers.errors.NETWORK_ERROR
      );

      mockGetNetwork.mockRejectedValueOnce(error);

      await expect(publish()).rejects.toBe(error);

      expect(mockEmitNewEvent).not.toHaveBeenCalled();
    });

    it.each<[ethers.errors, string]>([
      [ethers.errors.NONCE_EXPIRED, "nonce has already been used"],
      [ethers.errors.REPLACEMENT_UNDERPRICED, "replacement fee too low"],
      [ethers.errors.INSUFFICIENT_FUNDS, "insufficient funds"],
      [ethers.errors.CALL_EXCEPTION, "call revert exception"],
      [ethers.errors.UNPREDICTABLE_GAS_LIMIT, "cannot estimate gas"],
      [ethers.errors.TIMEOUT, "timeout"],
    ])(
      "propagates %s errors when emitting an event",
      async (code, reason) => {
        const error = logger.makeError(reason, code);

        mockEmitNewEvent.mockRejectedValueOnce(error);

        await expect(publish()).rejects.toBe(error);

        expect(mockWait).not.toHaveBeenCalled();
        expect(mockGetTransaction).not.toHaveBeenCalled();
        expect(mockGetBlock).not.toHaveBeenCalled();
      }
    );

    it("propagates errors while waiting for the transaction", async () => {
      const error = logger.makeError(
        "transaction was replaced",
        ethers.errors.TRANSACTION_REPLACED
      );

      mockWait.mockRejectedValueOnce(error);

      await expect(publish()).rejects.toBe(error);

      expect(mockGetTransaction).not.toHaveBeenCalled();
      expect(mockGetBlock).not.toHaveBeenCalled();
    });

    it("propagates errors when retrieving the transaction", async () => {
      const error = new Error("Transaction not found");

      mockGetTransaction.mockRejectedValueOnce(error);

      await expect(publish()).rejects.toBe(error);

      expect(mockGetBlock).not.toHaveBeenCalled();
    });

    it("propagates errors when retrieving the block", async () => {
      const error = new Error("Block not found");

      mockGetBlock.mockRejectedValueOnce(error);

      await expect(publish()).rejects.toBe(error);
    });

    describe("publish queue", () => {
        it("processes concurrent publications sequentially", async () => {
            let releaseFirstTransaction!: () => void;
            let notifyFirstStarted!: () => void;

            const firstStarted = new Promise<void>((resolve) => {
            notifyFirstStarted = resolve;
            });

            const firstTransaction = new Promise<void>((resolve) => {
            releaseFirstTransaction = resolve;
            });

            mockWait.mockImplementationOnce(() => {
            notifyFirstStarted();
            return firstTransaction;
            });

            const first = publish({ eventType: "CREATE" });
            const second = publish({ eventType: "UPDATE" });

            await firstStarted;

            try {
            // The first transaction is still pending
            expect(mockEmitNewEvent).toHaveBeenCalledTimes(1);
            expect(mockGetBlock).not.toHaveBeenCalled();
            } finally {
            releaseFirstTransaction();
            await Promise.all([first, second]);
            }

            expect(mockEmitNewEvent).toHaveBeenCalledTimes(2);
            expect(mockWait).toHaveBeenCalledTimes(2);

            expect(mockEmitNewEvent.mock.calls[0][4]).toBe("CREATE");
            expect(mockEmitNewEvent.mock.calls[1][4]).toBe("UPDATE");

            expect(mockGetBlock.mock.invocationCallOrder[0]).toBeLessThan(
            mockEmitNewEvent.mock.invocationCallOrder[1]
            );
        });

        it("continues processing after a failed transaction", async () => {
            const error = new Error("Transaction failed");

            mockEmitNewEvent.mockRejectedValueOnce(error);

            const first = publish({ eventType: "CREATE" });
            const second = publish({ eventType: "UPDATE" });

            await expect(first).rejects.toBe(error);
            await expect(second).resolves.toBe(timestamp);

            expect(mockEmitNewEvent).toHaveBeenCalledTimes(2);
            expect(mockWait).toHaveBeenCalledTimes(1);
        });

        it("returns the corresponding timestamp for each publication", async () => {
            mockGetBlock
            .mockResolvedValueOnce({ timestamp: 1700000001 })
            .mockResolvedValueOnce({ timestamp: 1700000002 })
            .mockResolvedValueOnce({ timestamp: 1700000003 });

            const results = await Promise.all([
            publish({ eventType: "CREATE" }),
            publish({ eventType: "UPDATE" }),
            publish({ eventType: "DELETE" }),
            ]);

            expect(results).toEqual([
            1700000001,
            1700000002,
            1700000003,
            ]);

            expect(mockEmitNewEvent).toHaveBeenCalledTimes(3);
        });
        });
  });
});