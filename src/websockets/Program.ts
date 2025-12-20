import { Array, Cause, Chunk, Effect, Option, pipe, Schema, Stream } from "effect"
import type { PrivateMessage } from "./scratchpad.js"
import { DisplayNameSchema, PrivateMessageSchema } from "./scratchpad.js"

const PingSchema = pipe(
  Schema.TemplateLiteralParser(Schema.Literal("PING "), Schema.String),
  Schema.transform(
    Schema.Struct({
      command: Schema.Literal("PING"),
      message: Schema.String
    }),
    {
      strict: true,
      decode: ([, message]) => ({ command: "PING" as const, message }),
      encode: (s) => ["PING ", s.message] as const
    }
  )
)
const MessageSchema = Schema.Union(PingSchema, PrivateMessageSchema, Schema.String)
type MessageSchema = typeof MessageSchema.Type

const TWITCH_IRC_URL = "wss://irc-ws.chat.twitch.tv:443"

const program = ({ channel }: { channel: string }) =>
  Effect.gen(function*() {
    const ws = new WebSocket(TWITCH_IRC_URL)

    yield* Effect.addFinalizer(() => Effect.succeed(() => ws.close()))
    ws.onopen = () => {
      ws.send("CAP REQ :twitch.tv/membership twitch.tv/tags twitch.tv/commands")

      // Anonymous login
      ws.send("PASS SCHMOOPIIE") // Any fake password works for anonymous
      ws.send("NICK justinfan12345") // Anonymous username
      ws.send(`JOIN #${channel}`)

      console.log(`Joined #${channel}\n`)
    }

    const source = yield* pipe(
      Stream.async<MessageSchema | null, Cause.TimeoutException>((emit) => {
        ws.addEventListener("message", (event) => {
          void emit(
            pipe(
              event.data,
              Schema.decodeUnknown(MessageSchema),
              Effect.map((data) => Chunk.make(data)),
              Effect.catchTag("ParseError", () => Effect.succeed(Chunk.make(null)))
            )
          )
        })

        ws.addEventListener("close", () => {
          void emit(Effect.fail(Option.some(new Cause.TimeoutException())))
        })

        ws.addEventListener("error", () => {
          void emit(Effect.fail(Option.some(new Cause.TimeoutException())))
        })
      }),
      Stream.share({ capacity: "unbounded" })
    )

    yield* Effect.log(
      Stream.tap(source, (data) =>
        Effect.gen(function*() {
          yield* Effect.log("Receiving data...")
          yield* Effect.log(`Data: ${JSON.stringify(data)}`)
        }))
    )

    const pingStream = pipe(
      source,
      Stream.filter(Schema.is(PingSchema)),
      Stream.tap((data) => Effect.succeed(() => ws.send(`PONG ${data.message}`)))
    )

    const privateMessageStream = pipe(
      source,
      Stream.filter(Schema.is(PrivateMessageSchema)),
      Stream.tap(showMessage)
    )

    return yield* pipe(
      Stream.merge(pingStream, privateMessageStream),
      Stream.runDrain
    )
  }).pipe(Effect.scoped)

Effect.runPromise(
  program({ channel: "higherorderfunctioning" }).pipe(Effect.catchAll(() =>
    Effect.succeed(() => {
      console.log("FAILED MISREABLY")
    })
  ))
)

const showMessage = Effect.fn(function*(data: PrivateMessage) {
  const [tags, , message] = data

  const displayNameTag = pipe(
    tags,
    Array.filter(Schema.is(DisplayNameSchema)),
    Array.take(1)
  )

  yield* Effect.log(`${displayNameTag}: ${message}`)
})
