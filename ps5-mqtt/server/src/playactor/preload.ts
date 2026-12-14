// Preloaded into every `playactor` child process (NODE_OPTIONS --require, see
// ./client.ts). playactor takes over the keep-alive socket of its sess/ctrl
// request as the Remote Play control channel; Node >= 22.23 destroys a pooled
// keep-alive socket as soon as unsolicited data arrives on it, so `standby`
// silently died on the PS5's first reply. Never pool sockets in this process.
// https://github.com/FunkeyFlo/ps5-mqtt/issues/678
import http from "http"

const OriginalAgent = http.Agent

http.Agent = class extends OriginalAgent {
  constructor(options?: http.AgentOptions) {
    super(options)
    this.removeAllListeners("free")
    this.on("free", () => {})
  }
}

// For the sign-in on wake (../minion-autostart.ts): the PS5 keeps a Remote Play
// login only if the control session stays up a few seconds after it, its
// heartbeats answered (playactor's protocol does that), as ps5upload found.
// `playactor login` closes at once, so hold the close back.
const holdMs = Number(process.env.PS5_MQTT_LOGIN_HOLD_MS)
if (holdMs > 0) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const remoteplay = require("playactor/dist/connection/remoteplay") as {
      RemotePlayDeviceConnection: { prototype: { close(): Promise<void> } }
    }
    const proto = remoteplay.RemotePlayDeviceConnection.prototype
    const close = proto.close
    process.stderr.write(`ps5-mqtt: hold ready (${holdMs} ms)\n`)
    proto.close = async function (this: unknown) {
      process.stderr.write(`ps5-mqtt: hold ${holdMs} ms before closing\n`)
      await new Promise((resolve) => setTimeout(resolve, holdMs))
      return close.call(this)
    }
  } catch (error) {
    // An older or newer playactor: sign in without the hold.
    process.stderr.write(`ps5-mqtt: no hold: ${String(error)}\n`)
  }
}
