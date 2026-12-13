import { afterEach, expect, it, jest } from "@jest/globals"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { CredentialManager } from "playactor/dist/credentials"
import { DiskCredentialsStorage } from "playactor/dist/credentials/disk-storage"
import { WriteOnlyStorage } from "playactor/dist/credentials/write-only-storage"
import { RemotePlayRegistration } from "playactor/dist/remoteplay/registration"
import {
  DeviceStatus,
  DeviceType,
  DiscoveryVersions,
} from "playactor/dist/discovery/model"
import { writeReactorSession } from "../../minion-autostart"
import { validAccountId, offlineRequester } from "../offline"

const device = {
  id: "AABBCCDDEEFF",
  type: DeviceType.PS5,
  name: "Test",
  address: { address: "192.0.2.5", family: "IPv4" as const, port: 9302 },
  status: DeviceStatus.AWAKE,
  hostRequestPort: 997,
  extras: {},
  discoveryVersion: DiscoveryVersions.PS5,
  systemVersion: "1",
}
const accountId = "AQIDBAUGBwg="
const pin = "01234567"
const registration = {
  "PS5-Mac": "aa:bb:cc:dd:ee:ff",
  "PS5-RegistKey": Buffer.from("abcd1234").toString("hex"),
  "RP-Key": "ab".repeat(16),
  "RP-KeyType": "0",
  "AP-Name": "",
  "AP-Bssid": "",
}
afterEach(() => {
  jest.restoreAllMocks()
})

it("accepts only canonical eight-byte Base64 account IDs", () => {
  expect(validAccountId(accountId)).toBe(true)
  for (const value of [
    null,
    1,
    "",
    "AQIDBAUGBwh=",
    "AQIDBAUGBw==",
    "AQIDBAUGBwg9",
  ])
    expect(validAccountId(value)).toBe(false)
})

it("pairs locally and persists a registration usable by Reactor", async () => {
  const register = jest
    .spyOn(RemotePlayRegistration.prototype, "register")
    .mockResolvedValue(registration)
  const dir = await mkdtemp(path.join(tmpdir(), "pair-"))
  try {
    const file = path.join(dir, "credentials.json")
    const manager = new CredentialManager(
      offlineRequester(accountId, pin),
      new WriteOnlyStorage(new DiskCredentialsStorage(file)),
    )
    const credentials = await manager.getForDevice(device)
    expect(register).toHaveBeenCalledWith(device, { accountId, pin })
    expect(credentials["user-credential"]).toBe(String(0xabcd1234))
    expect(await readFile(file, "utf8")).not.toContain(pin)
    await writeReactorSession(dir, file, {
      ...device,
      available: true,
      transitioning: false,
      normalizedName: "test",
    })
    expect(
      JSON.parse(await readFile(path.join(dir, "keys.json"), "utf8")),
    ).toEqual({ regist_key: "abcd1234", morning: registration["RP-Key"] })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

it("rejects a response from another console", async () => {
  jest
    .spyOn(RemotePlayRegistration.prototype, "register")
    .mockResolvedValue({ ...registration, "PS5-Mac": "112233445566" })
  await expect(
    offlineRequester(accountId, pin).requestForDevice(device),
  ).rejects.toThrow("Invalid PS5 registration")
})
