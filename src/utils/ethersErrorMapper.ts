import { ethers } from "ethers";

const CODE_MAP: Partial<Record<string, number>> = {
    [ethers.errors.NOT_IMPLEMENTED]: 500,
    [ethers.errors.SERVER_ERROR]: 502,
    [ethers.errors.TIMEOUT]: 504,
    [ethers.errors.UNKNOWN_ERROR]: 500,
    [ethers.errors.UNSUPPORTED_OPERATION]: 500,
    [ethers.errors.BUFFER_OVERRUN]: 500,
    [ethers.errors.NUMERIC_FAULT]: 500,
    [ethers.errors.INVALID_ARGUMENT]: 400,
    [ethers.errors.MISSING_ARGUMENT]: 400,
    [ethers.errors.UNEXPECTED_ARGUMENT]: 400,
    [ethers.errors.CALL_EXCEPTION]: 502,
    [ethers.errors.INSUFFICIENT_FUNDS]: 500,
    [ethers.errors.NETWORK_ERROR]: 502,
    [ethers.errors.NONCE_EXPIRED]: 409,
    [ethers.errors.REPLACEMENT_UNDERPRICED]: 409,
    [ethers.errors.TRANSACTION_REPLACED]: 409,
    [ethers.errors.UNPREDICTABLE_GAS_LIMIT]: 502,
}

export interface EthersMappedError { status: number; message: string; }

export function mapEthersError(error: any): EthersMappedError | undefined {
    const status = CODE_MAP[error?.code];
    if (typeof status !== "number") return undefined;
    return { 
        status, 
        message: `${error.code}: ${error.reason ?? error.message}`
    };
}