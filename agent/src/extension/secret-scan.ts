import { parentPort, workerData } from "node:worker_threads";
import { secretMatchListOf } from "@kanthord/contracts/src/v1/secret.ts";

parentPort?.postMessage(secretMatchListOf(workerData));
