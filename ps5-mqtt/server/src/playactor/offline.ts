import type { IDiscoveredDevice } from "playactor/dist/discovery/model"
import type { IRemotePlayCredentials } from "playactor/dist/credentials/model"
import { registKeyToCredential } from "playactor/dist/credentials/oauth/requester"
import { RemotePlayRegistration } from "playactor/dist/remoteplay/registration"
import { decodePlayactorRegistrationKey } from "../minion-autostart"

export function validAccountId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length === 12 &&
    Buffer.from(value, "base64").length === 8 &&
    Buffer.from(value, "base64").toString("base64") === value
  )
}

export function offlineRequester(accountId: string, pin: string) {
  return {
    async requestForDevice(
      device: IDiscoveredDevice,
    ): Promise<IRemotePlayCredentials> {
      const registration = await new RemotePlayRegistration().register(device, {
        accountId,
        pin,
      })
      const key = decodePlayactorRegistrationKey(registration["PS5-RegistKey"])
      if (
        !key ||
        registration["PS5-Mac"]?.replace(/:/g, "").toUpperCase() !==
          device.id.toUpperCase() ||
        !/^[a-f0-9]{32}$/i.test(registration["RP-Key"])
      ) {
        throw new Error("Invalid PS5 registration")
      }
      return {
        "app-type": "r",
        "auth-type": "R",
        "client-type": "vr",
        model: "w",
        "user-credential": registKeyToCredential(
          Buffer.from(key).toString("hex"),
        ),
        accountId,
        registration,
      }
    },
  }
}
