import { ethers } from "ethers";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { publishDOMEEvent } from "../../src/api/DLTInterface";
import router from "../../src/routes/routes";
import { IllegalArgumentError } from "../../src/exceptions/IllegalArgumentError";
import request from "supertest";

const logger = new ethers.utils.Logger("test");

jest.mock(
    "../../src/api/DLTInterface",
    () => ({
        // Only need to mock publishDOMEEvent() from DLTInterface.ts
        ...jest.requireActual<typeof import("../../src/api/DLTInterface")>("../../src/api/DLTInterface"),
        publishDOMEEvent: jest.fn()
    })
);

// Mocked function
const mockPublishDOMEEvent = jest.mocked(publishDOMEEvent)

// Fake server with JSON processing for requests & responses
const express = require("express")
const testApp = express()
testApp.use(express.json())
testApp.use("/", router)

// Tests
describe(
    "TEST - POST /api/v1/publishEvent",
    () => {
        beforeEach(() => {
            mockPublishDOMEEvent.mockReset()
        })

        it(
            "returns 201 when the event is published successfully",
            async () => {
                let response
                const timestamp = 123456789
                mockPublishDOMEEvent.mockResolvedValueOnce(timestamp)
                response = await request(testApp)
                        .post("/api/v1/publishEvent")
                        .send({}) // No need for body since it is mocked
                expect(response.status).toBe(201)
                expect(response.body).toBe(timestamp)
                expect(mockPublishDOMEEvent).toHaveBeenCalledTimes(1)
            }
        )

        it(
            "returns 400 when publishDOMEEvent throws IllegalArgumentError",
            async () => {
                let response
                const error = new IllegalArgumentError("Something went terribly wrong!")
                mockPublishDOMEEvent.mockRejectedValueOnce(error)
                response = await request(testApp)
                        .post("/api/v1/publishEvent")
                        .send({})
                expect(response.status).toBe(400)
                expect(response.text).toBe(error.message)
            }
        )

        it(
            "returns 409 when error is NONCE_EXPIRED",
            async () => {
                let response
                const reason = "nonce has already been used"
                const error = ethers.logger.makeError(
                    reason, 
                    ethers.errors.NONCE_EXPIRED
                )
                const expectedMsg = `Ethers error: ${ethers.errors.NONCE_EXPIRED}: ${reason}`
                mockPublishDOMEEvent.mockRejectedValueOnce(error)
                response = await request(testApp)
                        .post("/api/v1/publishEvent")
                        .send({})
                expect(response.status).toBe(409)
                expect(response.text).toBe(expectedMsg)

            }
        )

        it(
            "returns 400 when error is MISSING_ARGUMENT",
            async () => {
                let response
                const reason = "missing argument"
                const error = ethers.logger.makeError(
                    reason, 
                    ethers.errors.MISSING_ARGUMENT
                )
                const expectedMsg = `Ethers error: ${ethers.errors.MISSING_ARGUMENT}: ${reason}`
                mockPublishDOMEEvent.mockRejectedValueOnce(error)
                response = await request(testApp)
                        .post("/api/v1/publishEvent")
                        .send({})
                expect(response.status).toBe(400)
                expect(response.text).toBe(expectedMsg)

            }
        )

        it(
            "returns 502 when error is NETWORK_ERROR", 
            async () => {
                const reason = "could not detect network";
                const error = ethers.logger.makeError(reason, ethers.errors.NETWORK_ERROR);
                const expectedMsg = `Ethers error: ${ethers.errors.NETWORK_ERROR}: ${reason}`;
                mockPublishDOMEEvent.mockRejectedValueOnce(error);
                const response = await request(testApp)
                    .post("/api/v1/publishEvent")
                    .send({});
                expect(response.status).toBe(502);
                expect(response.text).toBe(expectedMsg);
            }
        );

        it(
            "returns 500 and prefers reason over message for unknown errors", 
            async () => {
                const error = Object.assign(new Error("Original error message"), {
                    reason: "Something went wrong",
                });
                mockPublishDOMEEvent.mockRejectedValueOnce(error);
                const response = await request(testApp)
                    .post("/api/v1/publishEvent")
                    .send({});
                expect(response.status).toBe(500);
                expect(response.text).toBe(error.reason);
            }
        );

        it(
            "returns 500 and uses message when reason is missing", 
            async () => {
                const error = new Error("Something went wrong");

                mockPublishDOMEEvent.mockRejectedValueOnce(error);

                const response = await request(testApp)
                    .post("/api/v1/publishEvent")
                    .send({});

                expect(response.status).toBe(500);
                expect(response.text).toBe(error.message);
            }
        );

        it(
            "returns 500 and uses the default message when reason and message are missing", 
            async () => {
                const error = {};

                mockPublishDOMEEvent.mockRejectedValueOnce(error);

                const response = await request(testApp)
                    .post("/api/v1/publishEvent")
                    .send({});

                expect(response.status).toBe(500);
                expect(response.text).toBe(
                    "An unknown error occurred when publishing a DOME event"
                );
            }
        );
    }
)

